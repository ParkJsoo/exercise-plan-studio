import hashlib

import pytest

from evals.consultation_spans import extract, predictions, reconstruct, restore_context, score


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
    assert result["non_final_verbatim_pair"] == 0
    restored = restore_context(case["memo"], draft)
    assert restored["summary"] == "기록이 달라요. 중간에 쉬었어요."
    assert score({"A": case}, {"A": restored})["non_final_verbatim_pair"] == 1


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


def test_restore_context_before_and_after_a_single_question():
    q = "2.5km가 맞나요?"
    before, after = "어제는 5km라고 했어요.", "정정할게요. 기록은 없고 뛰기는 보류예요."
    for left, right in [("", after), (before, after), (before, "")]:
        memo = f"{left} {q} {right}".strip()
        expected = {"question": q, "summary": f"{left} {right}".strip()}
        assert restore_context(memo) == expected
        assert restore_context(memo, {"question": q, "summary": "뛰어도 돼요."}) == expected
        for invalid in ({}, [], {"question": []}, {"question": "5km가 맞나요?"}):
            assert not restore_context(memo, invalid)
    assert restore_context(MEMO, PAIR) == PAIR
    result = score(CASES, {"A": dict(PAIR, summary=f'“{PAIR["summary"]}”')})
    assert result["both"] == 1 and result["verbatim_pair"] == 0


def test_indirect_question_requires_an_exact_model_quote():
    q = "어느 쪽인지 궁금해요."
    memo = q + " 기록은 아직 없어요."
    assert not restore_context(memo)
    assert not restore_context(memo, {"question": q[:-1] + "?"})
    assert restore_context(memo, {"question": q}) == {"question": q, "summary": "기록은 아직 없어요."}


@pytest.mark.parametrize("memo,question", [
    (MEMO, "적죠?"),
    (MEMO, "지금은 2.5km 걸어요. 어디에 적죠?"),
    ("기록이 없어요. 언제죠? 언제죠?", "언제죠?"),
    ("어디죠? 언제죠?", "언제죠?"),
    ("언제죠? 어디인지 궁금해요.", "언제죠?"),
    ("언제죠?라고 했어요. 기록은 없어요.", "언제죠?"),
    ("기록이 없어요. 언제죠.", "언제죠."),
    ("언제죠?", "언제죠?"),
    ("언제죠? " + "가" * 139, "언제죠?"),
    ("언제죠? 내부 메모입니다.", "언제죠?"),
])
def test_ambiguous_truncated_or_ineligible_question(memo, question):
    assert not restore_context(memo, {"question": question})


@pytest.mark.parametrize("memo,question", [
    ("언제죠? 어디인지 궁금해요.아직 기록은 없어요.", "언제죠?"),
    ("뛰기는 보류예요\n언제죠? 기록은 없어요.", "뛰기는 보류예요\n언제죠?"),
    ("뛰기는 보류예요。언제죠? 기록은 없어요.", "뛰기는 보류예요。언제죠?"),
])
def test_both_methods_abstain_on_unsupported_boundaries(memo, question):
    assert not restore_context(memo)
    assert not restore_context(memo, {"question": question})
