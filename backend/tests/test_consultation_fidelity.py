import json

import pytest

from backend.app.consultation_wording import wording, safe_sentence, compact


def propose(note, **override):
    payload = dict(evidence=note, summary="운동이 궁금하시군요.", question="어떤 운동을 할까요?", check="일상")
    return wording(note, json.dumps({**payload, **override}))


@pytest.mark.parametrize("context,question,expected", [
    ("수영 강습은 50분인데 물에 들어가서 움직인 건 25분이에요.", "운동 일지에는 몇 분으로 써요?", "일지"),
    ("댄스 수업을 주 3번 신청했다고 했는데 정정할게요. 대기 1번 빼면 확정은 2번이에요.", "대기도 계획에 넣어요?", "대기"),
    ("병원에서 아직 계단은 피하랬어요.", "평지 걷기도 되는지는 못 물어봤는데 누구한테 확인해야 돼요?", "담당자"),
    ("작년엔 배드민턴을 쳤는데 지금은 안 해요.", "동네에서 처음으로 게이트볼을 배우려면 어디에 문의해요?", "문의"),
    ("어제 자전거로 2.5km 갔어요.", "지난주 3km랑 비교해도 될까요?", "비교"),
    ("영상 보니 여덟 번 중 끝까지 내려간 건 다섯 번이네요.", "나머지도 횟수에 넣어요?", "시도"),
])
def test_quote_the_complete_account_without_resolving_it(context, question, expected):
    draft = propose(context + " " + question, evidence=context, summary="전혀 다른 내용을 말씀하셨네요.")
    assert draft["question"] == question
    assert draft["summary"] == f"“{context}”" and draft["sourceQuote"]
    assert expected in draft["check"]


@pytest.mark.parametrize("note", [
    "아빠는 30분 걷는대요. 저는 어떻게 할까요?",
    "처방전에는 10분이라고 적혀 있어요. 시간을 더 늘려도 될까요?",
    "오늘은 20분씩 하세요. 운동은 어떤가요?",
    "예약 번호 1234예요. 어떻게 바꾸나요?",
    "한 달이라고 했나요? 실제로는 2주예요. 다시 배울까요?",
    "병원에서 뛰지 말랬어요. 정정할게요. 뛰어도 될까요?",
    "영희 님과 20분 걸었어요. 내일도 걸을까요?",
    "30분 운동을 승인했어요. 일정은 어떻게 되나요?",
    "요가를 20분 했어요. 다음 주도 할까요? 아니요, 취소할게요.",
])
def test_never_forward_ambiguous_or_private_notes_as_a_quote(note):
    assert not propose(note).get("sourceQuote")


def test_untrusted_generated_wording_cannot_supply_an_activity_or_a_decision():
    note = "공원에서 운동할 때 음악을 듣고 싶어요. 어떤 음악을 고를까요?"
    for summary in ("공원에서 런지를 늘려야 하는군요.", "공원에서 버피를 더 해야겠네요.", "공원에서 스쿼트를 하시네요."):
        assert propose(note, summary=summary)["summary"] != summary
    note = "공원에서 운동할 때 음악을 듣고 싶어요."
    assert "런지" not in propose(note, question="공원에서 런지를 할까요?")["question"]
    assert not propose("수영은 30분이에요. 일지에는 어떻게 적나요?", evidence="없는 내용").get("sourceQuote")


def test_spacing_between_subject_and_verb_is_not_a_duration():
    note = "수영 강습은 50분인데 움직인 건 25분이에요."
    assert safe_sentence("수영 강습 시간과 움직인 시간이 달라서 궁금하신 거군요.", compact(note), r"군요\.")
    assert not safe_sentence("수영 강습을 이 달 동안 하시는군요.", compact(note), r"군요\.")


@pytest.mark.parametrize("context", [
    "형이 당뇨라고 해요. 저는 20분 걸었어요.", "김가상입니다. 어제 30분 걸었어요.",
    "공원에서 매일 20분 걸으세요.", "걷기는 20분만 해도 됩니다.",
    "수영을 20분 해도 괜찮아요.", "매일 10분씩 뛰어야 해요.", "제 동료는 주 2번 걸어요.",
])
def test_unquoted_context_cannot_import_an_identifier_or_order(context):
    assert not propose(context + " 언제 시작할까요?", evidence="언제 시작할까요?").get("sourceQuote")


@pytest.mark.parametrize("note,wrong", [
    ("지난주 자전거를 10분 탔어요. 이번 주에는 15분 탔어요. 지난주와 이번 주를 비교해도 될까요?", "두 기구"),
    ("지난주 20분 운동 수업이 있었어요. 공원까지 가는데 대기 5분도 포함할까요?", "신청"),
])
def test_incidental_activity_does_not_select_the_comparison(note, wrong):
    assert wrong not in propose(note)["check"]


@pytest.mark.parametrize("note,wrong", [
    ("공원에서 운동했어요. 맞게 한 걸까요?", "공원에서 두 주 운동하셨네요."),
    ("공원에 가서 음악을 들어요. 어떤 음악을 고를까요?", "공원에서 준비운동을 하시네요."),
    ("산책은 안 했어요. 다른 방법은 없을까요?", "산책을 하시는군요."),
])
def test_generated_summary_cannot_add_duration_activity_or_reverse_denial(note, wrong):
    draft = propose(note, summary=wrong)
    assert draft["summary"] != wrong
    if "안 했어요" in note:
        assert "안 했어요" in draft["summary"]


@pytest.mark.parametrize("note,fragment", [
    ("공원 코스가 1.5km라는데 안쪽도 거리가 같나요?", "경로"),
    ("휴식이 40초가 아니고 30초예요. 타이머 소리로 구분하려면 어떻게 하죠?", "소리"),
    ("팔을 당기지 말라고 들었어요. 다음 수업은 뭘 확인해야 해요?", "담당자"),
    ("운동 전에 모여요. 맨 앞에 세워요, 맨 뒤에 세워요?", "역할"),
    ("수영이 아니라 체조로 신청했어요. 시간표에서 어떻게 찾아요?", "신청 내역"),
])
def test_context_and_question_stay_together(note, fragment):
    draft = propose(note)
    assert fragment in draft['check']
    assert draft['question'] in note
    if "맨 앞" in note:
        assert "맨 앞" in draft["question"] and "맨 뒤" in draft["question"]


@pytest.mark.parametrize("context", [
    "저는 김가상이라고 해요. 10분 걸었어요.", "이제 10분 걸어도 돼요.", "달리기 허가가 났어요.",
])
def test_identity_and_permission_are_not_member_summaries(context):
    assert not propose(context + " 누구한테 확인하면 되나요?").get("sourceQuote")


def test_cancellation_is_not_a_new_registration():
    draft = propose("요가를 화요일에 신청했어요. 수업을 취소하려면 어디에 문의할까요?")
    assert "취소" in draft["check"] and "초보자" not in draft["check"]
