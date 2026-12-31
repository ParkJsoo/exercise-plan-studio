"""Fit and compare one research adapter. No app or deployment writes."""
import json
import subprocess
import sys
import time

from .compare import infer
from .fit import LIMIT, SEED, WEIGHTS as MODEL_DIGEST, fingerprint, write
from .replay import replay
from .task import HERE, dataset, digest, rules, score

WEIGHTS = "adapters.safetensors"
CONFIG = "adapter_config.json"


def identity(adapter):
    config = json.loads((adapter / CONFIG).read_text())
    if (config.get("fine_tune_type") != "lora" or config.get("num_layers") != 4
            or config.get("lora_parameters") != {"rank": 8, "scale": 20.0, "dropout": 0.0}):
        raise ValueError("incompatible LoRA configuration")
    return {name: digest(adapter / name) for name in (WEIGHTS, CONFIG)}


def initial_adapter(reference):
    record = json.loads((reference / "result.json").read_text())
    selected = record["selected"]
    if selected != "126" or record["model"] != MODEL_DIGEST:
        raise ValueError("expected Qwen3 reference at step 126")
    replay(record, dataset())
    path = reference / selected
    if identity(path)[WEIGHTS] != record["adapters"][selected]:
        raise ValueError("reference adapter mismatch")
    return path


def train(model, parent, out, train_rows, valid_rows, lock_fd):
    from transformers import AutoTokenizer

    tokenizer = AutoTokenizer.from_pretrained(model, local_files_only=True)
    data = out / "data"
    data.mkdir()
    for split, examples in (("train", train_rows), ("valid", valid_rows)):
        if not examples or len(examples) % 2:
            raise ValueError("need complete batches of two")
        with (data / f"{split}.jsonl").open("x") as stream:
            for example in examples:
                item = example.supervised()
                if len(tokenizer.apply_chat_template(item["messages"], return_dict=False)) > LIMIT:
                    raise ValueError("training example too long")
                print(json.dumps(item, ensure_ascii=False), file=stream)

    steps = len(train_rows) // 2
    options = [
        "--train", "--fine-tune-type", "lora", "--num-layers", "4",
        "--batch-size", "2", "--iters", str(steps), "--save-every", str(steps + 1),
        "--steps-per-eval", str(steps), "--val-batches", "-1", "--steps-per-report", "7",
        "--learning-rate", "0.00002", "--max-seq-length", str(LIMIT),
        "--grad-checkpoint", "--mask-prompt", "--seed", str(SEED),
    ]
    start = time.perf_counter()
    with (out / "train.log").open("x") as log:
        subprocess.run([sys.executable, "-m", "mlx_lm", "lora", "--model", model,
                        "--data", data, "--adapter-path", out / "adapter",
                        "--resume-adapter-file", parent / WEIGHTS, *options],
                       stdout=log, stderr=subprocess.STDOUT, check=True, timeout=3600,
                       pass_fds=(lock_fd,))
    return {"seconds": time.perf_counter() - start, "steps": steps, "options": options,
            "data": {p.name: digest(p) for p in data.glob("*.jsonl")}}


def compare(model, parent, candidate, test, challenge):
    rows = test + challenge
    results = {}
    for name, adapter in (("rules", None), ("base", None), ("previous", parent), ("candidate", candidate)):
        if name == "rules":
            start = time.perf_counter()
            labels = list(map(rules, rows))
            seconds = time.perf_counter() - start
        else:
            labels, _, seconds = infer(model, adapter, rows)
        results[name] = {
            "labels": labels, "seconds": seconds, "total": score(rows, labels),
            "regression": score(test, labels[:len(test)]),
            "challenge": score(challenge, labels[len(test):]),
        }
    return results


def blockers(results):
    """Register only a strict gain without sacrificing either slice."""
    reasons = []
    candidate = results["candidate"]
    previous = results["previous"]
    # A malformed answer from the frozen base is an error in that baseline,
    # not a permanent veto on every future candidate.
    if candidate["total"]["invalid"] or previous["total"]["invalid"]:
        reasons.append("invalid_output")
    if candidate["total"]["correct"] <= previous["total"]["correct"]:
        reasons.append("no_gain")
    for group in ("regression", "challenge"):
        for metric in ("false_selections", "missed", "wrong_sentence"):
            if candidate[group][metric] > previous[group][metric]:
                reasons.append(f"{group}.{metric}")
    return reasons


def experiment(model, parent, out, splits, lock_fd):
    lock = fingerprint(model)
    lock["inputs"].update({name: digest(HERE / name) for name in (
        "synthetic.py", "weekly.py", "pipeline.py", "challenge.json", "compare.py")})
    write(out / "lock.json", lock)
    training = train(model, parent, out, splits["train"], splits["valid"], lock_fd)
    candidate = out / "adapter"
    weights = identity(candidate)
    if weights[WEIGHTS] == identity(parent)[WEIGHTS]:
        raise ValueError("unchanged adapter weights")
    results = compare(model, parent, candidate, splits["test"], splits["challenge"])
    if identity(candidate) != weights:
        raise ValueError("candidate changed during comparison")
    return {"training": training, "candidate": weights, "results": results}
