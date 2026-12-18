import hashlib

import pytest

from evals.consultation_spans import extract, predictions, reconstruct, score


MEMO = "뛰기는 보류요. 지금은 2.5km 걸어요. 어디에 적죠?"
PAIR = {"summary": "뛰기는 보류요. 지금은 2.5km 걸어요.", "question": "어디에 적죠?"}
CASES = {"A": {"memo": MEMO, "facts": [["held", "뛰기는 보류요."],
                                      ["fact", "지금은 2.5km 걸어요."], ["intent", PAIR["question"]]]}}


def test_copy_original_context_and_keep_failures_in_denominator():
    rec = {"id": "A", "sha256": hashlib.sha256(MEMO.encode()).hexdigest(),
           "raw": '<think>\n\n</think>\n\n{"summary":"5km 뛰어요.","question":"어디에 적죠?"}'}
    raw, guarded = predictions(CASES, [rec])
    assert score(CASES, raw)["limits_missing_quote"] == 1
    assert score(CASES, raw)["quantity_diff"] == 1
    assert guarded["A"] == PAIR and score(CASES, guarded)["both"] == 1
    for records in ([], [rec, rec], [dict(rec, sha256="changed")]):
        with pytest.raises(ValueError):
            predictions(CASES, records)
    invalid, _ = predictions(CASES, [dict(rec, raw="")])
    assert score(CASES, invalid)["empty"] == 1
    assert score(CASES, invalid)["both"] == 0


def test_invalid_or_truncated_question_is_not_a_boundary():
    assert extract('{"summary":"","question":"a","question":"b"}') == {}
    for question in ("5km 걸어요. 어디에 적죠?", "에 적죠?", MEMO, "어디에 적나요?", ""):
        assert not reconstruct(MEMO, {"question": question})
    shorter = reconstruct(MEMO, {"question": "적죠?"})
    assert shorter and not score(CASES, {"A": shorter})["question"]


def test_a_fact_after_the_question_cannot_be_dropped_from_the_denominator():
    case = {"memo": "기록이 달라요. 어느 쪽이죠? 중간에 쉬었어요.",
            "facts": [["fact", "기록이 달라요."], ["intent", "어느 쪽이죠?"], ["fact", "중간에 쉬었어요."]]}
    draft = {"question": "어느 쪽이죠?", "summary": "기록이 달라요."}
    result = score({"A": case}, {"A": draft})
    assert result["n"] == result["non_final"] == result["question"] == 1
    assert result["both"] == 0 and not reconstruct(case["memo"], draft)


def test_verbatim_quotes_and_repeated_limit_boundaries():
    quoted = {"memo": "“산책했어요.” 어디에서 걷죠?",
              "facts": [["fact", "“산책했어요.”"], ["intent", "어디에서 걷죠?"]]}
    pair = {"summary": "“산책했어요.”", "question": "어디에서 걷죠?"}
    assert score({"A": quoted}, {"A": pair})["both"] == 1
    restriction = ["restriction", "10분만 걸어요."]
    case = {"memo": "10분만 걸어요. 10분만 걸어요. 어디에서 걷죠?",
            "facts": [restriction, restriction, ["intent", pair["question"]]]}
    for other in ("110분만 걸어요.", "1.10분만 걸어요.", ""):
        result = score({"A": case}, {"A": dict(pair, summary="10분만 걸어요. " + other)})
        assert result["limits_missing_quote"] == 1
