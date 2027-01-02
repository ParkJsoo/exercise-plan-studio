from unittest.mock import patch

from tools import compare_evidence as bench


def test_retrieval_ablation_keeps_both_outside_questions():
    bigrams = bench.retrieval(False)
    assert bigrams["supported_at_3"] == [3, 3]
    assert bigrams["rank"]["conversion"] and not bigrams["rank"]["swimming"]
    assert bench.retrieval(True)["supported_at_3"] == [0, 3]


def test_model_conditions_rotate_and_failures_stay_in_denominator():
    seen = []

    def select(q, hits):
        _, ids, fields, formula = bench.CASES[q]
        seen.append((q, [h.id for h in hits]))
        if len(seen) == 1:
            raise OSError("unavailable")
        return bench.ev.Proposal(claims=ids, facts=fields, calculation="percent" if formula else "none"), {}

    with patch.object(bench.api, "select", side_effect=select):
        result = bench.compare()
    assert len(seen) == 45
    ratio = [hits for q, hits in seen if q == "ratio"]
    assert [len(h) for h in ratio] == [0, 3, 2, 3, 2, 0, 2, 0, 3]
    summary = result["summary"]
    assert summary["none"]["status"] == {"error": 1, "missing": 8, "outside": 6}
    assert summary["none"]["answers"] == [0, 9]
    assert summary["none"]["links"] == 0
    assert summary["retrieved"]["answers"] == summary["gold"]["answers"] == [9, 9]
    assert summary["retrieved"]["supported_links"] == summary["gold"]["required_links"] == 18
    assert summary["retrieved"]["withheld"] == [6, 6]


def test_input_and_search_failures_stay_in_denominator():
    with patch.object(bench.ev, "validate_request", side_effect=ValueError("invalid")):
        result = bench.compare()
    assert all(row["status"] == {"error": 15} for row in result["summary"].values())
    with patch.object(bench.ev.Index, "search", side_effect=ValueError("unavailable")):
        assert bench.trial("ratio", "retrieved")["status"] == "error"
