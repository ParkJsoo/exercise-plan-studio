import hashlib
import json

import pytest

from evals import consultation_actions as actions, consultation_boundaries as boundaries
from evals import consultation_candidates as combo, consultation_clauses as clauses
from evals import consultation_requests as requests


def votes(memo, index):
    def record(module):
        return {"id": "s", "raw": json.dumps({"index": index}),
                "sha256": hashlib.sha256(memo.encode()).hexdigest(), "prompt": module.prompt_digest(memo)}

    cases = {"s": {"memo": memo}}
    base = [record(clauses)]
    alternatives = [record(combo)] if combo.review_keys(cases, base) else []
    reviews = [record(requests)] if requests.review_keys(cases, base, alternatives) else []
    return cases, base, alternatives, reviews


@pytest.mark.parametrize("before,method,question,after", [
    ("자유형 배우는 중인데요, ", "얼굴을 옆으로 회전해서 ", "숨 쉴 때 시선은 어디에 둬요?", ""),
    ("", "체중을 한쪽 발로 이동해서 ", "방향을 바꾸는 법이 궁금해요.", " 인라인은 혼자 배우고 있어요."),
    ("제가 초보인데요,  ", "발목을 바깥으로 외번해서 ", "어떻게 딛죠?", "  쉬는 날이에요."),
    ("처음이에요. ", "팔꿈치로 견인해서 ", "언제 멈추나요?", ""),
    ("연습 중. ", "링을 통과해서 방향을 전환해서 ", "달려도 될까요?", ""),
    ("첫날이에요. ", "로프로 회선해서 ", "착지하는 법을 배워도 될까요?", ""),
    ("장비는 빌렸어요. ", "양손으로만 조타해서 ", "물살을 거슬러도 되나요?", ""),
    ("그립을 바꿨어요. ", "손목을 반대쪽으로 회외해서 ", "어떻게 넘길까요?", ""),
    ("첫 수업입니다. ", "오른손, 왼손으로 번갈아 투척해서 ", "어떻게 버텨요?", ""),
    ("", "엄지, 검지를 밀착해서 ", "어떻게 잡나요?", " 아직 초보예요."),
])
def test_recover_arguments_of_unlisted_predicates(before, method, question, after):
    memo = before + method + question + after
    index = clauses.candidates(memo).index((len(before + method), len(before + method + question))) + 1
    records = votes(memo, index)
    assert boundaries.locate(*records)[0]["s"]["question"] == question
    notes, status = actions.locate(*records)
    assert status["s"] == "linked"
    assert notes["s"] == {"before": before, "question": method + question, "after": after}


@pytest.mark.parametrize("part,tail", [
    ("어제 몸통을 회전해서 ", "어디가 불편한 걸까요?"),
    ("친구가 체중을 이동해서 ", "어떻게 하는지 궁금해요."),
    ("공을 던지는 연습을 시작해서 ", "호흡은 어떻게 맞출까요?"),
    ("동생은 스키를 연습해서 ", "저는 뭘 할까요?"),
    ("지난 대회를 포기해서 ", "새 대회를 준비하려면 얼마나 걸리나요?"),
    ("물을 자꾸 먹어서 ", "호흡은 어떻게 맞추죠?"),
    ("거꾸로 서기가 무서워서 ", "물구나무 연습은 어디서부터 시작할까요?"),
    ("매트를 주문해서 ", "오늘은 실내에서 뭘 할까요?"),
    ("중량을 정정해서 ", "신청해도 될까요?"),
    ("친구가 시범을 보였는데 바를 낚아채서 ", "어떻게 버티나요?"),
    ("친구가 시범을 보였는데 손목을 회내해서 ", "어떻게 버티나요?"),
    ("레슨을 결제해서 ", "준비물은 뭔가요?"),
    ("철봉을 대여해서 ", "주말에 반납해도 될까요?"),
    ("링을 통과해서 ", "동료는 어디로 가나요?"),
    ("링을 통과해서 ", "저는 언제 가나요?"),
    ("기록을 수정하라고 해서 ", "어떻게 하나요?"),
])
def test_do_not_promote_background_to_method(part, tail):
    note = {"before": "초보자입니다. " + part, "question": tail, "after": ""}
    assert actions._restore(note["before"] + tail, note) == note


@pytest.mark.parametrize("choice", [0, -1, 999, None])
def test_do_not_infer_a_vote_from_the_action(choice):
    records = votes("첫 수업입니다. 상체를 회선해서 다음엔 어떻게 하죠?", choice)
    assert actions.locate(*records) == boundaries.locate(*records)
    assert not actions.locate(*records)[0]["s"]


def test_keep_verification_of_original_records():
    memo = "첫 수업입니다. 몸을 신전해서 몇 초 유지할까요?"
    cases, base, alt, reviews = votes(memo, 3)
    with pytest.raises(ValueError):
        actions.locate(cases, base * 2, alt, reviews)
    cases["s"]["memo"] = memo.replace("몸을", "다리를")
    with pytest.raises(ValueError):
        actions.locate(cases, base, alt, reviews)


def test_do_not_consume_the_only_context_or_cross_a_sentence():
    for before in ("한 손으로 투척해서 ", "한 손으로 투척해서. ", "한 손으로 투척해서\n"):
        note = {"before": before, "question": "표적을 맞히려면 어떻게 하나요?", "after": ""}
        assert actions._restore(before + note["question"], note) == note


@pytest.mark.parametrize("memo", [
    "초보예요. 2주 전에 무릎을 수술해서 어떤 운동을 할까요?",
    "초보예요. 두 달 전 헬스장을 방문해서 어떤 운동을 할까요?",
    "초보예요. 5kg이 아니고, 3kg으로 수정해서 어떤 운동을 하나요?",
    "초보예요. 몸무게를 잘못 기록해서 어떻게 고치나요?",
    "첫 방문입니다. 회전 동작을 제한해서 어떤 운동이 좋을까요?",
    "엄지, 검지를 밀착해서 어떻게 잡나요?",
])
def test_preserve_medical_history_corrections_and_unsplittable_lists(memo):
    records = votes(memo, len(clauses.candidates(memo)))
    previous = boundaries.locate(*records)
    assert previous[0]["s"]
    assert actions.locate(*records) == previous
