import hashlib
import json

import pytest

from evals import consultation_boundaries as boundaries, consultation_candidates as combo
from evals import consultation_clauses as clauses, consultation_requests as requests


def record(memo, choice, module):
    return {"id": "case", "raw": json.dumps({"index": choice}),
            "prompt": module.prompt_digest(memo), "sha256": hashlib.sha256(memo.encode()).hexdigest()}


def resolve(memo, index, alternative=0):
    cases = {"case": {"memo": memo}}
    first = [record(memo, index, clauses)]
    second, reviews = [], []
    if combo.review_keys(cases, first):
        second.append(record(memo, alternative, combo))
    if requests.review_keys(cases, first, second):
        reviews.append(record(memo, index, requests))
    notes, status = boundaries.locate(cases, iter(first), iter(second), iter(reviews))
    return notes["case"], status["case"]


@pytest.mark.parametrize("before,question,after", [
    ("지하가 어두워서 ", "낮에만 뛴다면 몇 분 해야 하나요?", " 수요일은 쉬어요."),
    ("무릎이 아픈데 ", "통증이 없을 때만 걸어도 되나요?", ""),
    ("지난 거리는 3km, 아니 1.5km였고 ", "내일 비가 오면 어디서 걷나요?", ""),
    ("갑자기 일정이 바뀌다 보니 ", "쉬는 날은 어느 쪽이 나을지 궁금해요.", ""),
    ("일찍 가야 해서  ", "수업 도중 나가도 되나요?", "\r\n주말엔 쉬어요."),
])
def test_move_background_outside_the_question_without_rewriting(before, question, after):
    memo = before + question + after
    note, status = resolve(memo, 1)
    assert status == "separated"
    assert note == {"before": before, "question": question, "after": after}


@pytest.mark.parametrize("before,method,tail", [
    ("공간이 없어서 ", "의자에 앉아서 ", "얼마나 쉬어야 하나요?"),
    ("목요일엔 안 하는데 ", "아침에만 몰아서 ", "해도 되나요?"),
    ("시간이 부족해서 ", "속도를 줄여서 ", "해도 될까요?"),
    ("처음이에요. ", "수건을 접어서 ", "손목에 대고 해도 되나요?"),
    ("처음이에요. ", "팔을 들어서 ", "몇 초 버틸까요?"),
    ("위치가 달라요. ", "두 줄을 연결해서 ", "써도 될까요?"),
    ("시간이 없어서 ", "두 동작을 조합해서 ", "해도 되나요?"),
    ("높이가 달라서 ", "안장 높이를 조절해서 ", "타도 될까요?"),
    ("어제 해 봤는데요, ", "몸통을 회전해서 ", "몇 초 버틸까요?"),
])
def test_restore_a_detached_method_without_absorbing_background(before, method, tail):
    note, status = resolve(before + method + tail, 3)
    assert status == "restored"
    assert note == {"before": before, "question": method + tail, "after": ""}


@pytest.mark.parametrize("question", [
    "딱 5분씩 나눠서 해도 될까요?",
    "30분이 아니라 10분이라면 뛰어도 돼요?",
    "벽에 기대서 몇 초 버텨야 할까요?",
    "걸어서 출근하려면 몇 분 일찍 나갈까요?",
    "오전과 오후 중에서 어느 쪽이 나을까요?",
    "세 번에 나눠서 연습한다면 간격은 어떻게 정하죠?",
])
def test_keep_whole_conditional_and_comparative_requests(question):
    assert resolve("첫 방문. " + question, 2)[0]["question"] == question


def test_do_not_reassign_a_different_speakers_activity_to_the_member():
    note, _ = resolve("친구는 밖에서 뛰어서 저는 안에서 어떻게 뛰나요?", 2)
    assert note == {"before": "친구는 밖에서 뛰어서 ", "question": "저는 안에서 어떻게 뛰나요?", "after": ""}


@pytest.mark.parametrize("index", [0, -1, 2, True])
def test_require_a_valid_positive_choice_for_unsplit_notes(index):
    assert not resolve("바닥이 미끄러워서 실내에서는 언제 달리죠?", index)[0]


@pytest.mark.parametrize("alternative", [0, -1, 3, True])
def test_do_not_override_an_inconclusive_second_reading(alternative):
    memo = "첫 강습 보류 중 신청서를 어디에 내면 되나요?"
    assert not resolve(memo, 1, alternative)[0]


@pytest.mark.parametrize("memo", [
    "이전에는 일이 바빠서 회비가 궁금해서 상담받았어요.",
    "친구가 물어보는데 언제 시작하나요? 저는 보류.",
    "수업은 미정. 입장 문의, 시간표 요청.",
    "내부 메모. 가입한 지 오래돼서 어디로 가나요?",
])
def test_preserve_existing_vetoes(memo):
    for index in range(1, len(clauses.candidates(memo)) + 1):
        assert not resolve(memo, index)[0]


def test_reject_stale_and_duplicate_model_outputs():
    memo = "눈이 아픈데 수영장에서는 어떻게 하나요?"
    row = record(memo, 1, clauses)
    for rows in ([dict(row, prompt="old")], [dict(row, sha256="old")], [row, row], []):
        with pytest.raises(ValueError):
            boundaries.locate({"case": {"memo": memo}}, rows, [], [])


def test_score_measures_condition_offsets_independently_of_presence_in_context():
    bg, method, tail = "공간이 없어서 ", "의자에 앉아서 ", "얼마나 쉬어야 하나요?"
    memo = bg + method + tail
    case = {"memo": memo, "facts": [["fact", bg.strip()], ["intent", method + tail]],
            "required": ["의자에 앉아서"]}
    cases = {"case": case}
    note, _ = resolve(memo, 3)
    score = boundaries.score(cases, {"case": note})
    assert score["exact"] == score["required"] == 1
    assert not score["required_lost"] and not score["background"]
    short = {"before": bg + method, "question": tail, "after": ""}
    score = boundaries.score(cases, {"case": short})
    assert score["required_lost"] == score["truncated"] == 1
    assert boundaries.score(cases, {"case": {}})["required_empty"] == 1
    for bad in (dict(note, before=""), dict(note, question="허용"), dict(note, summary=memo)):
        with pytest.raises(ValueError):
            boundaries.score(cases, {"case": bad})
    with pytest.raises(ValueError):
        boundaries.score({"case": dict(case, required=["공간"])}, {"case": note})


@pytest.mark.parametrize("question", [
    "밴드를 양옆으로 당겨서 몇 초 유지하나요?",
    "두 다리를 겹쳐서 운동해도 되나요?",
    "공을 양 무릎에 끼워서 어떻게 연습할까요?",
])
def test_a_transitive_movement_is_not_a_reason(question):
    assert resolve("첫 수업입니다. " + question, 2)[0]["question"] == question


@pytest.mark.parametrize("before,question,index", [
    ("첫 수업입니다. 걷기가 힘들어서 ", "수영으로 바꿔도 될까요?", 3),
    ("시험 기간입니다. 어제는 오래 걸어서 ", "오늘은 쉬어도 되나요?", 3),
    ("어머니가 혼자 걸어서 ", "저는 체육관에 몇 시에 갈까요?", 2),
    ("수업 전입니다. 오늘은 휴일이어서 ", "어떻게 운동하면 좋을까요?", 3),
    ("손목에 힘이 들어서 ", "수영을 어떻게 할까요?", 2),
])
def test_do_not_restore_a_similar_ending_or_a_different_time_or_speaker(before, question, index):
    assert resolve(before + question, index)[0]["question"] == question


@pytest.mark.parametrize("memo", [
    "작년에 체육관이 추워서 난방 요청함.",
    "지난주에 공이 무거워서 교체 요청.",
    "친구가 운동장이 추워서 난방 부탁함.",
    "과거에는 날씨가 추워서 실내 수업 문의.",
])
def test_no_new_request_after_stripping_the_only_speaker_or_time_marker(memo):
    assert not resolve(memo, 1)[0]


@pytest.mark.parametrize("question", [
    "체육관 위치 정정 방법을 알고 싶습니다.",
    "20kg이 아니라 10kg으로 정정 요청할 수 있나요?",
    "중량을 20kg에서 10kg으로 정정하고 나면 몇 회로 바꿔야 하나요?",
])
def test_distinguish_a_request_to_correct_from_an_already_corrected_fact(question):
    assert resolve("등록은 보류. " + question, 2)[0]["question"] == question


@pytest.mark.parametrize("before,question,after,index", [
    ("테니스를 막 시작해서 ", "발 위치를 어떻게 잡나요?", " 한 번 배웠어요.", 2),
    ("첫 수업이에요. 운동을 새로 시작해서 ", "얼마나 해야 하나요?", "", 3),
    ("이번 달입니다. 취미로 시작해서 ", "어디로 가나요?", "", 3),
    ("이미 등록했어요. ", "7시에 시작해서 9시에 끝내도 될까요?", "", 3),
    ("저는 혼자입니다. ", "오후 5시 30분에 시작해서 몇 분 운동할까요?", "", 3),
    ("매일 혼자 해요. ", "손을 벽에 맞대서 운동해도 될까요?", "", 2),
    ("준비는 했어요. ", "준비운동부터 시작해서 몇 분 진행하나요?", "", 3),
    ("헬멧을 처음 써 보니 ", "끈 길이는 어떻게 맞추나요?", "", 1),
    ("주말에만 여유가 나다 보니 ", "조용한 곳에서 어떤 운동이 좋을까요?", "", 1),
    ("공간이 없으니 ", "문을 닫은 채로도 할 수 있는 운동은 뭔가요?", "", 1),
    ("기구를 꺼낸 김에 ", "초보는 어디에 서나요?", "", 1),
    ("거리가 짧아서 ", "벽에 손을 대서 균형을 잡을 수 있나요?", "", 2),
    ("공간이 좁으니까 ", "양손으로 지지해서 해도 될까요?", "", 2),
    ("동작이 서툴러서 ", "도구를 이용해서 해도 되나요?", "", 2),
    ("첫날이에요. ", "양손으로 눌러서 몇 초 유지하나요?", "", 2),
    ("수업은 처음. ", "양팔을 휘둘러서 몸을 풀어도 되나요?", "", 2),
    ("수업은 처음. ", "운동장을 빙 둘러서 뛰어도 되나요?", "", 2),
])
def test_separate_experience_but_keep_the_requested_sequence(before, question, after, index):
    assert resolve(before + question + after, index)[0] == {
        "before": before, "question": question, "after": after}
