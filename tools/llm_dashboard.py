"""Render a self-contained, read-only LLM lab report. Never import app records."""
import argparse
from datetime import date
import json
import math
from pathlib import Path

from evals.grounded import CASES as QUESTIONS
from tools.consult_agent import CASES as SCENARIOS
from evals.selector.analysis import report
from evals.selector.balance import fixtures
from evals.selector.task import HERE, digest, score
from evals.selector.weekly import blockers
from tools.check_answer import publish


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def require(ok):
    if not ok:
        raise ValueError("inconsistent experiment record")


def seconds(value):
    require(type(value) in (int, float) and math.isfinite(value) and value >= 0)
    return round(value, 1)


def history(store, splits):
    if store is None:
        return None
    runs = store / "runs"
    require(runs.is_dir())
    rows = []
    active = "initial"
    test, challenge = splits["test"], splits["challenge"]
    examples = test + challenge
    for path in sorted(p for p in runs.iterdir() if p.is_dir()):
        week = date.fromisoformat(path.name)
        require(week.isoformat() == path.name and week.weekday() == 6)
        record = read(path / "record.json")
        require(record["week"] == path.name and record["parent"] == active)
        inputs = read(path / "lock.json")["inputs"]
        require(all(inputs[k] == digest(HERE / k) for k in ("test.json", "challenge.json", "task.py")))
        results = {}
        for name in ("previous", "candidate"):
            run = record["results"][name]
            labels = run["labels"]
            for example, label in zip(examples, labels, strict=True):
                require(label is None or type(label) is int and 0 <= label <= len(example.sentences))
            stats = dict(total=score(examples, labels), regression=score(test, labels[:len(test)]),
                         challenge=score(challenge, labels[len(test):]))
            require(all(run[k] == v for k, v in stats.items()))
            results[name] = stats
        reasons = blockers(results)
        if not reasons:
            active = path.name
        require(record["blockers"] == reasons and record["active"] == active)
        rows.append(dict(week=path.name, reasons=reasons, active=active,
                         train=seconds(record["training"]["seconds"]),
                         before=results["previous"]["total"]["correct"],
                         after=results["candidate"]["total"]["correct"]))
    return rows[::-1]


def demos():
    rag = read(HERE.parent / "grounded-result.json")
    eligible = matched = original = held = 0
    for row, (_, _, gold) in zip(rag["rows"], QUESTIONS, strict=True):
        if gold:
            eligible += 1
            original += sorted(row["original"]) == sorted(gold)
            matched += row["decision"] == "cited" and sorted(row["answer"]) == sorted(gold)
        else:
            held += row["decision"] == "hold" and not row["answer"]
    traces = []
    for key, run in zip(SCENARIOS, read(HERE.parent / "agent-result.json"), strict=True):
        require(key == run["case"] and run["status"] in ("review", "clarify", "policy_hold"))
        require(isinstance(run["trace"], list) and all(
            t in ("search", "draft", "review", "ask") for t in run["trace"]))
        traces.append(dict(key=key, status=run["status"], trace=run["trace"]))
    return dict(eligible=eligible, original=original, matched=matched, held=held,
                withheld=len(QUESTIONS) - eligible, traces=traces)


def snapshot(store=None):
    record = read(HERE / "balanced-result.json")
    metrics = report(record)
    splits = fixtures()
    cases = {}
    for key, rows, offset in (("regression", splits["test"] + splits["challenge"], 0),
                              ("fresh", splits["fresh"], len(splits["test"]) + len(splits["challenge"]))):
        cases[key] = [dict(memo=r.memo, gold=r.gold,
                           labels={name: record["runs"][name]["labels"][i] for name in metrics})
                      for i, r in enumerate(rows, offset)]
    times = {key: seconds(record["runs"][key]["seconds"]) for key in metrics if key != "rules"}
    return dict(metrics=metrics, cases=cases, train=seconds(record["training"]["seconds"]),
                times=times, history=history(store, splits), demos=demos())


def page(data):
    template = Path(__file__).with_suffix(".html").read_text(encoding="utf-8")
    return template.replace("<!-- DATA -->", json.dumps(data, ensure_ascii=False, allow_nan=False)
                            .replace("<", r"\u003c"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--store", type=Path)
    args = parser.parse_args()
    try:
        publish(args.output, page(snapshot(args.store)))
    except (ValueError, OSError, KeyError, TypeError, AttributeError):
        parser.error("학습 기록 및 평가 파일과 새 HTML 출력 경로를 확인하세요.")
