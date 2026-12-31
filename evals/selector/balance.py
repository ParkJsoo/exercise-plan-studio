"""Fixed-window ablation, isolated from the scheduled model registry."""
import argparse
from datetime import date
import json
import os
from pathlib import Path
import tempfile

from .compare import infer
from .fit import fingerprint, write
from .pipeline import prepare
from .task import Example, HERE, digest, rules, score, validate
from .weekly import WEIGHTS, identity, initial_adapter, train

CUTOFF = date(2026, 12, 27)
TAILS = ("안내는 읽었어요.", "처음이라 낯설어요.", "내용을 미리 보고 있어요.", "조금 전에 공지를 봤어요.")


def rebalance(rows):
    """Vary sentence length without changing which requests are current."""
    fixed = [r for r in rows if not r.family.startswith("synth-")]
    generated = [r for r in rows if r.family.startswith("synth-")]
    for i in range(0, len(generated), 4):
        live, withdrawn, multiple, changed = generated[i:i + 4]
        day = i // 4
        # Keep the actual request and context. No hold or request markers in the suffix.
        ask = live.sentences[live.gold - 1]
        context = live.sentences[2 - live.gold]
        position = 1 if day % 3 == 0 else 2
        pair = (ask, context) if position == 1 else (context, ask)
        live = Example(live.family, position, " ".join((*pair, TAILS[day % len(TAILS)])))
        if day % 2 == 0:
            withdrawn = Example(withdrawn.family, 0, ask + " " + withdrawn.sentences[-1])
        fixed.extend((live, withdrawn, multiple, changed))
    return fixed


def fixtures():
    with tempfile.TemporaryDirectory() as temp:
        splits = prepare(Path(temp), CUTOFF, CUTOFF)
    splits["fresh"] = [Example(*row) for row in json.loads((HERE / "fresh.json").read_text())]
    validate(splits)
    return splits


def run(model, reference, weekly, out):
    os.environ.update(HF_HUB_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1", TOKENIZERS_PARALLELISM="false")
    parent = initial_adapter(reference)
    baseline = weekly / "adapter"
    original = json.loads((weekly / "record.json").read_text())
    lock = fingerprint(model)
    control = json.loads((weekly / "lock.json").read_text())
    if control["model"] != lock["model"] or control["versions"] != lock["versions"]:
        raise ValueError("model or runtime changed")
    if any(digest(HERE / key) != value for key, value in control["inputs"].items()):
        raise ValueError("control source changed")
    splits = fixtures()
    fixed = rebalance(splits["train"])
    validate({**splits, "train": fixed})
    if (original["week"] != str(CUTOFF) or original["parent_identity"] != identity(parent)
            or original["candidate"] != identity(baseline)
            or [r.supervised() for r in splits["train"]] !=
            [json.loads(s) for s in (weekly / "data/train.jsonl").read_text().splitlines()]):
        raise ValueError("weekly control mismatch")
    out.mkdir(parents=True)
    inputs = {p.name: digest(p) for p in HERE.iterdir() if p.suffix in (".py", ".json")
              and p.name != "balanced-result.json"}
    write(out / "lock.json", dict(lock, study=inputs))
    with (out / "study.lock").open("x") as guard:
        training = train(model, parent, out, fixed, splits["valid"], guard.fileno())
    if training["options"] != original["training"]["options"]:
        raise ValueError("training options changed")
    groups = {name: splits[name] for name in ("test", "challenge", "fresh")}
    rows = sum(groups.values(), [])
    runs = {"rules": {"labels": list(map(rules, rows))}}
    for name, adapter in (("base", None), ("previous", parent), ("weekly", baseline), ("balanced", out / "adapter")):
        labels, _, seconds = infer(model, adapter, rows)
        runs[name] = {"labels": labels, "seconds": seconds}
        if adapter:
            runs[name]["weights"] = identity(adapter)[WEIGHTS]
        print(name, score(rows, labels), flush=True)
    write(out / "balanced-result.json", {"inputs": inputs, "versions": lock["versions"],
        "training": training, "runs": runs})


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ("model", "reference", "weekly", "out"):
        parser.add_argument(arg, type=Path)
    run(**vars(parser.parse_args()))
