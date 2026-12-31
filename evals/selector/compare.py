"""Select by validation only, then compare on identical notes."""
import gc
import json
from pathlib import Path
import shutil
import tempfile
import time

from .extend import verify_run
from .fit import SEED, arguments, write
from .task import HERE, dataset, digest, parse, rules, score, selection_key

CAP = 16


def infer(model_path, adapter, rows):
    import mlx.core as mx
    from mlx_lm import load
    from mlx_lm.generate import batch_generate
    from mlx_lm.sample_utils import make_sampler

    mx.random.seed(SEED)
    model, tokenizer = load(str(model_path), adapter_path=str(adapter) if adapter else None)
    predictions, responses = [], []
    start = time.perf_counter()
    for i in range(0, len(rows), 8):
        batch = rows[i:i + 8]
        prompts = [tokenizer.apply_chat_template(
            row.prompt(), add_generation_prompt=True, return_dict=False) for row in batch]
        result = batch_generate(model, tokenizer, prompts=prompts, max_tokens=CAP,
                                sampler=make_sampler(temp=0), verbose=False, return_token_ids=True)
        for row, text, ids in zip(batch, result.texts, result.token_ids, strict=True):
            predictions.append(parse(text, row) if len(ids) < CAP else None)
            responses.append({"text": text, "tokens": len(ids)})
    seconds = time.perf_counter() - start
    del model, tokenizer
    gc.collect()
    mx.clear_cache()
    return predictions, responses, seconds


def evaluate(model, run, out):
    splits = dataset()
    lock, trained = verify_run(model, run)
    phase = run / "extension"
    extra = json.loads((phase / "trained.json").read_text())
    epoch = len(splits["train"]) // 2
    parent = trained["files"][f"{2 * epoch:07}_adapters.safetensors"]
    if extra["parent"] != parent or extra["extend"] != digest(HERE / "extend.py"):
        raise ValueError("extension mismatch")
    adapters, hashes = {}, {}
    for offset, folder, info in [(0, run / "adapter", trained), (2 * epoch, phase, extra)]:
        for step in (epoch, 2 * epoch):
            key = str(offset + step)
            dest = out / key
            dest.mkdir()
            weights = f"{step:07}_adapters.safetensors"
            for name, target in [(weights, "adapters.safetensors"), ("adapter_config.json", "adapter_config.json")]:
                shutil.copyfile(folder / name, dest / target)
                if digest(dest / target) != info["files"][name]:
                    raise ValueError("checkpoint mismatch")
            adapters[key] = dest
            hashes[key] = info["files"][weights]

    def predict(split, name):
        rows = splits[split]
        labels, raw, elapsed = infer(model, None if name == "base" else adapters[name], rows)
        write(out / f"{split}-{name}.json", raw)
        print(split, name, score(rows, labels), round(elapsed, 2), flush=True)
        return {"labels": labels, "seconds": elapsed}

    valid = {name: predict("valid", name) for name in adapters}
    best = min(valid, key=lambda name: selection_key(score(splits["valid"], valid[name]["labels"])))
    write(out / "selected.json", {"selected": best, "valid": valid})
    test = {"rules": {"labels": list(map(rules, splits["test"]))},
            "base": predict("test", "base"), "lora": predict("test", best)}
    # Only synthetic labels, timing and provenance go in this portable record.
    write(out / "result.json", {
        "inputs": lock["inputs"], "versions": lock["versions"], "model": lock["model"]["model.safetensors"],
        "adapters": hashes, "extend": extra["extend"],
        "training_seconds": [trained["seconds"], extra["seconds"]], "selected": best, "valid": valid, "test": test,
        "compare": digest(HERE / "compare.py"),
    })


if __name__ == "__main__":
    model_path, run_path = arguments()
    if (run_path / "comparison").exists():
        raise FileExistsError("comparison already exists, use replay instead")
    with tempfile.TemporaryDirectory(dir=run_path) as temp:
        output = Path(temp)
        evaluate(model_path, run_path, output)
        output.rename(run_path / "comparison")
