import hashlib
import json

import pytest

from evals import consultation_candidates as combo, consultation_clauses as clauses
from evals import consultation_context as context, consultation_requests as requests


def record(memo, index, module):
    return {"id": "case", "raw": json.dumps({"index": index}),
            "sha256": hashlib.sha256(memo.encode()).hexdigest(), "prompt": module.prompt_digest(memo)}


def resolve(memo, index, second=None):
    cases = {"case": {"memo": memo}}
    first = [record(memo, index, clauses)]
    alternatives, reviews = [], []
    if combo.review_keys(cases, first):
        alternatives.append(record(memo, index if second is None else second, combo))
    if requests.review_keys(cases, first, alternatives):
        reviews.append(record(memo, index, requests))
    outputs, statuses = context.locate(cases, iter(first), iter(alternatives), iter(reviews))
    return outputs["case"], statuses["case"]


@pytest.mark.parametrize("before,question,after", [
    ("동생은 주말반이 궁금하대요. ", "저는 어디서 타나요?", " 주 2회 탑니다."),
    ("집에 계단만 있어서 ", "오르기부터 해도 되나요?", " 층수는 미확인."),
    ("작년엔 걸었어요.\r\n", "지금은 언제 타나요?", "  내년에는 쉬어요."),
    ("  수영은 보류. ", "언제 시작하나요?", "\t수영은 보류.  "),
    ("", "지난번 기록을 알려 주세요.", " 1.5km가 아니고 1.2km예요."),
    ("기초반 등록 전. ", "시작 시각을 알려 주시면 감사하겠습니다.", ""),
])
def test_original_order_does_not_join_the_two_sides(before, question, after):
    memo = before + question + after
    output, _ = resolve(memo, 2 if before else 1)
    assert output == {"before": before, "question": question, "after": after}
    assert output["before"] + output["question"] + output["after"] == memo


def test_keep_verified_whole_sentence_including_the_initial_modifier():
    memo = "입구는 미정. 어느 코스부터 시작해서 어디로 돌아오나요? 버스는 안 타요."
    assert resolve(memo, 3, second=5)[0] == {
        "before": "입구는 미정. ", "question": "어느 코스부터 시작해서 어디로 돌아오나요?", "after": " 버스는 안 타요."}


@pytest.mark.parametrize("memo,index,status", [
    ("친구가 묻는데 몇 분 뛰나요? 저는 보류.", 2, "reported"),
    ("짝이 어디로 가느냐고 질문함. 저는 보류.", 1, "reported"),
    ("예전에 이용료가 궁금해서 상담받았어요.", 1, "past"),
    ("전에 시간표가 궁금해서 전화했어요. 수업은 보류.", 1, "past"),
    ("동생이 물어보는데요, 어디로 가나요? 저는 쉬어요.", 2, "reported"),
    ("동료가 묻는데 지금은 몇 시부터 이용할 수 있나요? 전 쉬어요.", 2, "reported"),
    ("친구가 묻는데 출발 전 어디로 가나요?", 2, "reported"),
    ("방문은 미정. 입장 문의,3층 이용 문의.", 2, "multiple"),
    ("운동장 첫 방문. 회비 문의, 준비물은 뭔가요?", 2, "multiple"),
    ("여긴 처음. 운동량 선택 문의, 거리 측정법도 알려주세요.", 2, "multiple"),
    ("지금은 집에서 합니다. 운동복 대여 문의, 교실 위치 안내 요청.", 2, "multiple"),
])
def test_look_beyond_an_isolated_choice(memo, index, status):
    assert resolve(memo, index) == ({}, status)


@pytest.mark.parametrize("memo,index,question", [
    ("친구가 묻는데 저는 어디로 가나요?", 2, "저는 어디로 가나요?"),
    ("친구가 묻는데 전 어디로 가나요?", 2, "전 어디로 가나요?"),
    ("친구가 못 와서 제가 묻는데 어디로 가나요?", 2, "어디로 가나요?"),
    ("동료가 물어보는데 제 경우는 얼마나 뛰나요?", 2, "제 경우는 얼마나 뛰나요?"),
    ("지금 회비가 궁금해서 전화했어요.", 1, "지금 회비가 궁금해서"),
    ("어제 낸 비용이 지금 궁금해서 전화했어요.", 1, "어제 낸 비용이 지금 궁금해서"),
    ("수영은 처음. 실내인지, 실외인지 궁금해요.", 2, "실내인지, 실외인지 궁금해요."),
    ("토요일만 가능. 오전인지, 오후인지 문의.", 2, "오전인지, 오후인지 문의."),
    ("운동은 처음. 공복에 할지, 밥 먹고 할지 궁금해요.", 2, "공복에 할지, 밥 먹고 할지 궁금해요."),
    ("회비가 궁금해서 지금 전화했어요.", 1, "회비가 궁금해서"),
    ("동료가 지난번에 물었어요. 오늘 몇 시에 시작하나요?", 2, "오늘 몇 시에 시작하나요?"),
    ("접수는 했어요. 평일, 주말 중 어느 쪽이 낫나요?", 2, "평일, 주말 중 어느 쪽이 낫나요?"),
    ("신청했어요. 평일인가요, 주말인가요?", 2, "평일인가요, 주말인가요?"),
    ("수업은 미정. 1,500m 기록 문의.", 2, "1,500m 기록 문의."),
])
def test_keep_current_questions_and_single_lists(memo, index, question):
    assert resolve(memo, index)[0]["question"] == question


def test_never_pick_the_first_of_two_indistinguishable_offsets():
    memo = "비용 문의. 비용 문의."
    assert context._position(memo, {"question": "비용 문의.", "summary": "비용 문의."}) is None


@pytest.mark.parametrize("index", [0, -1, True, 99])
def test_no_restoration_after_an_invalid_or_negative_vote(index):
    assert not resolve("미정. 수업은 언제 시작하나요?", index)[0]


def test_wrong_prompt_stale_memo_and_duplicate_records_are_rejected():
    memo = "대회는 보류. 어디로 가나요?"
    row = record(memo, 2, clauses)
    for rows in ([dict(row, prompt="old")], [dict(row, sha256="old")], [row, row], []):
        with pytest.raises(ValueError):
            context.locate({"case": {"memo": memo}}, rows, [], [])


def test_score_checks_actual_offsets_and_counts_background_inside_the_question():
    memo = "수업은 쉬는데 어디로 가나요? 다음 달은 미정."
    cases = {"x": {"memo": memo, "facts": [["held", "수업은 쉬는데"], ["intent", "어디로 가나요?"],
                                            ["unknown", "다음 달은 미정."]]}}
    good = {"before": "수업은 쉬는데 ", "question": "어디로 가나요?", "after": " 다음 달은 미정."}
    assert context.score(cases, {"x": good}) == {
        "n": 1, "middle": 1, "exact": 1, "separated": 1, "fact_overlap": 0}
    whole = dict(good, before="", question=good["before"] + good["question"])
    counts = context.score(cases, {"x": whole})
    assert counts["fact_overlap"] == 1 and not counts["exact"]
    assert context.score(cases, {"x": {}})["empty"] == 1
    for bad in (dict(good, after=""), dict(good, question="허가"), dict(good, summary=memo),
                dict(good, before="수업은 ", question="쉬는데 어디로 가나요?")):
        with pytest.raises(ValueError):
            context.score(cases, {"x": bad})
