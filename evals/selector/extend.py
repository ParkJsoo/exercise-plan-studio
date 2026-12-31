"""Warm-start two more epochs from the second checkpoint with a fresh optimizer."""
import json
import subprocess
import sys
import time

from .fit import LIMIT, SEED, arguments, fingerprint, write
from .task import HERE, dataset, digest


def verify_run(model, run):
    lock = json.loads((run / "lock.json").read_text())
    trained = json.loads((run / "trained.json").read_text())
    if any(lock[k] != v for k, v in fingerprint(model).items()):
        raise ValueError("model, dependencies or task changed since training")
    return lock, trained


def main():
    model, run = arguments()
    splits = dataset()
    _, trained = verify_run(model, run)
    data = run / "data"
    for split in ("train", "valid"):
        lines = (data / f"{split}.jsonl").read_text().splitlines()
        if list(map(json.loads, lines)) != [r.supervised() for r in splits[split]]:
            raise ValueError("training examples changed")
    steps = len(splits["train"])
    epoch = steps // 2
    parent = run / "adapter" / f"{steps:07}_adapters.safetensors"
    if digest(parent) != trained["files"][parent.name]:
        raise ValueError("parent checkpoint mismatch")
    phase = run / "extension"
    phase.mkdir()
    options = [
        "--train", "--fine-tune-type", "lora", "--num-layers", "4",
        "--batch-size", "2", "--iters", str(steps), "--save-every", str(epoch),
        "--steps-per-eval", str(epoch), "--val-batches", "-1", "--steps-per-report", "7",
        "--learning-rate", "0.00005", "--max-seq-length", str(LIMIT),
        "--grad-checkpoint", "--mask-prompt", "--seed", str(SEED + 1),
    ]
    start = time.perf_counter()
    with (phase / "train.log").open("x") as log:
        subprocess.run([sys.executable, "-m", "mlx_lm", "lora", "--model", model,
                        "--data", data, "--adapter-path", phase, "--resume-adapter-file", parent,
                        *options], stdout=log, stderr=subprocess.STDOUT, check=True)
    files = [phase / f"{step:07}_adapters.safetensors" for step in (epoch, steps)]
    files.append(phase / "adapter_config.json")
    write(phase / "trained.json", {
        "seconds": time.perf_counter() - start, "parent": digest(parent),
        "extend": digest(HERE / "extend.py"), "files": {p.name: digest(p) for p in files},
    })


if __name__ == "__main__":
    main()
