"""Rescore saved ablation labels offline. No MLX dependency."""
import argparse
import json
from pathlib import Path

from .balance import fixtures
from .task import HERE, digest, rules, score


def report(record):
    for name in ("test.json", "challenge.json", "fresh.json", "train.json", "valid.json",
                 "balance.py", "fit.py", "task.py", "synthetic.py", "weekly.py", "compare.py", "pipeline.py"):
        if record["inputs"][name] != digest(HERE / name):
            raise ValueError("study snapshot mismatch")
    splits = fixtures()
    known = splits["test"] + splits["challenge"]
    rows = known + splits["fresh"]
    runs = record["runs"]
    if runs["rules"]["labels"] != list(map(rules, rows)):
        raise ValueError("rule baseline changed")
    groups = {}
    for name in ("rules", "base", "previous", "weekly", "balanced"):
        labels = runs[name]["labels"]
        for row, label in zip(rows, labels, strict=True):
            if label is not None and (type(label) is not int or not 0 <= label <= len(row.sentences)):
                raise ValueError("invalid prediction")
        groups[name] = {}
        for key, data, pred in (("regression", known, labels[:len(known)]),
                                ("fresh", splits["fresh"], labels[len(known):])):
            middle = [i for i, row in enumerate(data) if len(row.sentences) == 3 and row.gold == 2]
            groups[name][key] = dict(score(data, pred), middle=len(middle),
                                     middle_correct=sum(pred[i] == 2 for i in middle))
    return groups


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("result", type=Path, nargs="?", default=HERE / "balanced-result.json")
    print(json.dumps(report(json.loads(parser.parse_args().result.read_text())), indent=2))
