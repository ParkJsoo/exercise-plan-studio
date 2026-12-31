"""Rescore the paired synthetic browser run without a model or browser."""
from collections import Counter
import json
from pathlib import Path
from statistics import median
import sys


def correct(row):
    if row["expected"]:
        return row["status"] == "returned" and sorted(row["hits"]) == sorted(row["expected"])
    return row["status"] in {"held", "policy_hold", "unavailable"} and not row["hits"]


def summary(rows):
    queries = [r for r in rows if not r["round"]]
    positive = [r for r in queries if r["expected"]]
    negative = [r for r in queries if not r["expected"]]
    timed = [r["searchMs"] for r in positive if r["searchMs"] is not None]
    tasks = [r for r in rows if r["round"]]
    completed = [r for r in tasks if r["status"] == "completed"]
    return {
        "questions": len(positive),
        "exact_question": sum(r["questionMatch"] is True and r["status"] != "error" for r in positive),
        "exact_sources": sum(map(correct, positive)),
        "exact_both": sum(correct(r) and r["questionMatch"] is True for r in positive),
        "hold_cases": len(negative),
        "no_sources_as_expected": sum(map(correct, negative)),
        "hold_outcomes": dict(Counter(r["status"] for r in negative)),
        "query_errors": sum(r["status"] == "error" for r in queries),
        "search_times": len(timed),
        "median_search_ms": median(timed) if timed else None,
        "tasks": len(tasks),
        "completed": len(completed),
        "identical": sum(r["sameGuide"] for r in completed),
        "median_task_ms": median(r["totalMs"] for r in completed) if completed else None,
        "median_actions": median(r["actions"] for r in completed) if completed else None,
        **{key: sum(r[key] for r in tasks) for key in ("fields", "characters", "corrections", "missing")},
    }


def compare(rows):
    groups = {arm: [r for r in rows if r["arm"] == arm] for arm in ("manual", "agent")}
    def pairs(group):
        return {(r["id"], r["width"], r["round"]): r for r in group}
    left, right = map(pairs, groups.values())
    if not left or left.keys() != right.keys() or len(left)*2 != len(rows) or any(
        left[k]["expected"] != right[k]["expected"] for k in left
    ):
        raise ValueError("Expected one manual and one agent run with the same target per pair")
    delta = [right[k]["totalMs"] - left[k]["totalMs"] for k in left if k[2]
             and left[k]["status"] == right[k]["status"] == "completed"
             and left[k]["sameGuide"] and right[k]["sameGuide"]]
    return {**{arm: summary(group) for arm, group in groups.items()},
            "matched_tasks": len(delta), "median_paired_delta_ms": median(delta) if delta else None}


if __name__ == "__main__":
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).with_name("consultation-flow-result.json")
    print(json.dumps(compare(json.loads(path.read_text(encoding="utf-8"))["rows"]), indent=2))
