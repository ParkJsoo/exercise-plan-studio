"""Recompute a published run using only Python and the synthetic fixtures."""
import argparse
import json
from pathlib import Path

from .task import HERE, dataset, digest, rules, score, selection_key


def replay(record, splits):
    for name in ("train.json", "valid.json", "test.json", "task.py", "fit.py"):
        if record["inputs"][name] != digest(HERE / name):
            raise ValueError(f"snapshot mismatch: {name}")
    if record["compare"] != digest(HERE / "compare.py") or record["extend"] != digest(HERE / "extend.py"):
        raise ValueError("comparison code changed")

    def checked(split, name):
        rows = splits[split]
        labels = record[split][name]["labels"]
        for row, p in zip(rows, labels, strict=True):
            if p is not None and (type(p) is not int or not 0 <= p <= len(row.sentences)):
                raise ValueError("invalid label")
        return score(rows, labels)

    n = len(splits["train"])
    valid = {str(i): checked("valid", str(i)) for i in range(n // 2, 2 * n + 1, n // 2)}
    if record["selected"] != min(valid, key=lambda name: selection_key(valid[name])):
        raise ValueError("validation choice mismatch")
    if record["test"]["rules"]["labels"] != list(map(rules, splits["test"])):
        raise ValueError("rule baseline changed")
    return {"valid": valid, "test": {k: checked("test", k) for k in ("rules", "base", "lora")}}


def paired(rows, baseline, tuned):
    counts = dict(both_correct=0, corrected=0, regressed=0, both_wrong=0)
    for row, before, after in zip(rows, baseline, tuned, strict=True):
        if before == row.gold:
            key = "both_correct" if after == row.gold else "regressed"
        else:
            key = "corrected" if after == row.gold else "both_wrong"
        counts[key] += 1
    return counts


def differences(rows, test):
    for row, rule, base, tuned in zip(rows, *(test[k]["labels"] for k in ("rules", "base", "lora")), strict=True):
        if rule == base == tuned == row.gold:
            continue
        yield {"family": row.family, "gold": row.gold, "rules": rule, "base": base, "lora": tuned,
               "excerpt": row.sentences[tuned - 1] if tuned else None}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("result", type=Path, nargs="?", default=HERE / "result.json")
    args = parser.parse_args()
    record = json.loads(args.result.read_text())
    splits = dataset()
    report = replay(record, splits)
    test = record["test"]
    report["base_to_lora"] = paired(splits["test"], test["base"]["labels"], test["lora"]["labels"])
    print(json.dumps(report, indent=2))
    for item in differences(splits["test"], record["test"]):
        print(json.dumps(item, ensure_ascii=False))
