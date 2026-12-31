"""Train two epochs on a local, frozen Qwen3 snapshot. Never overwrite a run."""
import argparse
from importlib.metadata import version
import json
import os
from pathlib import Path
import subprocess
import sys
import time

from .task import HERE, dataset, digest

WEIGHTS = "2a73c6c248601ab904e035548abd8e6abb65ea27dcb5f342fb0a8910eb44173f"
LIMIT = 256
SEED = 42


def fingerprint(model):
    files = sorted(p for p in model.iterdir() if p.suffix in {".safetensors", ".json", ".jinja", ".txt"})
    hashes = {p.name: digest(p) for p in files}
    if hashes.get("model.safetensors") != WEIGHTS:
        raise ValueError("expected mlx-community/Qwen3-4B-Instruct-2507-4bit")
    return {
        "model": hashes,
        "inputs": {name: digest(HERE / name) for name in (
            "task.py", "fit.py", "train.json", "valid.json", "test.json")},
        "versions": {pkg: version(pkg) for pkg in (
            "mlx", "mlx-lm", "mlx-metal", "transformers", "tokenizers", "numpy")},
    }


def arguments():
    parser = argparse.ArgumentParser()
    parser.add_argument("model", type=Path)
    parser.add_argument("run", type=Path)
    args = parser.parse_args()
    os.environ.update(HF_HUB_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1", TOKENIZERS_PARALLELISM="false")
    return args.model.resolve(strict=True), args.run


def write(path, value):
    with path.open("x") as stream:
        json.dump(value, stream, ensure_ascii=False, indent=2)
        stream.write("\n")


def main():
    model, run = arguments()
    splits = dataset()
    if any(len(splits[s]) % 2 for s in ("train", "valid")):
        raise ValueError("batch size 2 requires even train and validation counts")
    lock = fingerprint(model)
    from transformers import AutoTokenizer

    tokenizer = AutoTokenizer.from_pretrained(model, local_files_only=True)
    run.mkdir(parents=True, exist_ok=False)
    data = run / "data"
    data.mkdir()
    for split in ("train", "valid"):
        with (data / f"{split}.jsonl").open("x") as stream:
            for row in splits[split]:
                item = row.supervised()
                if len(tokenizer.apply_chat_template(item["messages"], return_dict=False)) > LIMIT:
                    raise ValueError(f"refusing truncation: {row.family}")
                print(json.dumps(item, ensure_ascii=False), file=stream)

    epoch = len(splits["train"]) // 2
    options = [
        "--train", "--fine-tune-type", "lora", "--num-layers", "4",
        "--batch-size", "2", "--iters", str(2 * epoch), "--save-every", str(epoch),
        "--steps-per-eval", str(epoch), "--val-batches", "-1", "--steps-per-report", "7",
        "--learning-rate", "0.00005", "--max-seq-length", str(LIMIT),
        "--grad-checkpoint", "--mask-prompt", "--seed", str(SEED),
    ]
    write(run / "lock.json", dict(lock, options=options))
    start = time.perf_counter()
    with (run / "train.log").open("x") as log:
        subprocess.run([sys.executable, "-m", "mlx_lm", "lora", "--model", model,
                        "--data", data, "--adapter-path", run / "adapter", *options],
                       stdout=log, stderr=subprocess.STDOUT, check=True)
    outputs = [run / "adapter" / f"{step:07}_adapters.safetensors" for step in (epoch, epoch * 2)]
    outputs.append(run / "adapter" / "adapter_config.json")
    write(run / "trained.json", {"seconds": time.perf_counter() - start,
                                 "files": {p.name: digest(p) for p in outputs}})


if __name__ == "__main__":
    main()
