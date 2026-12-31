"""The saved browser run is synthetic. CI rescoring requires no model."""
import json
import subprocess
from pathlib import Path

import pytest

from evals.consultation_flow import compare, correct


def saved():
    path = Path(__file__).resolve().parents[2] / "evals" / "consultation-flow-result.json"
    return json.loads(path.read_text(encoding="utf-8"))["rows"]


def test_evidence_order_is_not_scored_and_errors_are_never_a_hold():
    assert correct(dict(expected=["a", "b"], hits=["b", "a"], status="returned"))
    assert not correct(dict(expected=["a", "b"], hits=["a", "a"], status="returned"))
    for status in ("policy_hold", "held", "unavailable"):
        assert correct(dict(expected=[], hits=[], status=status))
        assert not correct(dict(expected=["a"], hits=[], status=status))
    assert not correct(dict(expected=[], hits=[], status="error"))
    assert not correct(dict(expected=["a"], hits=["a"], status="error"))


def test_missing_duplicate_or_mismatched_pairs_are_rejected():
    rows = saved()
    for invalid in (rows[1:], rows + rows[:2], [{**rows[0], "expected": []}, *rows[1:]]):
        with pytest.raises(ValueError):
            compare(invalid)


def test_task_errors_and_different_guides_exclude_pair_from_timing():
    rows = saved()
    tasks = [row for row in rows if row["round"]]
    tasks[0]["status"] = "error"
    tasks[2]["sameGuide"] = False
    assert compare(rows)["matched_tasks"] == 10


@pytest.mark.parametrize("file, exact, held", [
    ("consultation-flow-baseline.json", 5, 4),
    ("consultation-flow-result.json", 9, 5),
])
def test_published_comparison(file, exact, held):
    data = json.loads((Path(__file__).resolve().parents[2] / "evals" / file).read_text(encoding="utf-8"))
    assert data["msPerChar"] == 30 and data["model"] == "qwen3:4b-instruct-2507-q4_K_M"
    rows = data["rows"]
    scores = compare(rows)
    assert scores["matched_tasks"] == 12
    for arm, sources, holds in (("manual", exact, held), ("agent", 9, 5)):
        group = [r for r in rows if r["arm"] == arm]
        assert {(r["width"], r["round"], r["id"]) for r in group if r["round"]} == {
            (width, n, q) for width in (1366, 834, 390) for n in (1, 2) for q in ("moderate", "vigorous")
        }
        for r in group:
            assert set(r) == {"id", "arm", "width", "round", "expected", "hits", "status", "requests",
                              "searchMs", "questionMatch", "actions", "fields", "characters", "corrections",
                              "missing", "totalMs"} | ({"sameGuide"} if r["round"] else set())
            assert r["totalMs"] >= (r["searchMs"] or 0)
            assert r["requests"] == (0 if arm == "manual" or r["status"] == "unavailable"
                                     else 2 if r["id"] == "range" else 1)
        s = scores[arm]
        assert s["query_errors"] == 0
        assert s["questions"] == s["exact_question"] == s["search_times"] == 9
        assert s["exact_both"] == s["exact_sources"] == sources
        assert s["hold_cases"] == 5 and s["no_sources_as_expected"] == holds
        assert s["tasks"] == s["completed"] == s["identical"] == 12
        assert s["fields"] == 36 and s["characters"] == 666
        assert s["corrections"] == s["missing"] == 0
        assert s["median_actions"] == (14 if arm == "manual" else 13)


def test_failed_pdf_click_does_not_leave_an_unhandled_download_rejection():
    # No Playwright, server or model is needed for this failure path.
    subprocess.run(["node", "--unhandled-rejections=strict", "--input-type=module", "-e", """
        import assert from 'node:assert/strict'
        import flow from './evals/consultation-flow.cjs'
        let closed
        const page = {waitForEvent: () => new Promise((_, reject) => {closed = reject})}
        await assert.rejects(flow.downloadPdf(page, async () => {throw Error('click failed')}), /click failed/)
        closed(Error('target closed'))
        await new Promise(resolve => setImmediate(resolve))
        await flow.downloadPdf({waitForEvent: async () => ({failure: async () => null})}, async () => {})
    """], check=True)
