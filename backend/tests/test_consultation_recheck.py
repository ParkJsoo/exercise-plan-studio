import hashlib
import json

import pytest

from evals import consultation_candidates as combo, consultation_clauses as clauses
from evals import consultation_recheck as recheck, consultation_requests as requests
from evals import consultation_sequences as sequences


def records(memo, index=2):
    def response(module):
        return {"id": "s", "raw": json.dumps({"index": index}), "prompt": module.prompt_digest(memo),
                "sha256": hashlib.sha256(memo.encode()).hexdigest()}

    cases = {"s": {"memo": memo}}
    base = [response(clauses)]
    second = [response(combo)] if combo.review_keys(cases, base) else []
    reviews = [response(requests)] if requests.review_keys(cases, base, second) else []
    return cases, base, second, reviews


def confirmation(args, raw='{"index":1}'):
    memo = args[0]["s"]["memo"]
    return dict(args[1][0], raw=raw, prompt=recheck.prompt_digest(memo, args[1][0]["raw"]))


@pytest.mark.parametrize("before,question,after,index", [
    ("주말마다 산에 가요. ", "스틱 짚는 요령을 배우고 싶어요.", "", 2),
    ("출근길은 오르막입니다. ", "걷는 요령 좀 배워 가려고요.", "", 2),
    ("첫날. ", "손목 돌리는 법을 직접 배워 보고 싶은데요.", "", 2),
    ("초보예요. ", "발을 언제 뗄지 익히는 데 어떤 연습이 좋을까요?", "", 2),
    ("수영 중이에요. ", "몇 바퀴째인지 헷갈리지 않게 세는 방법이 뭐가 있을까요?", "", 2),
    ("영상이 있어요. ", "손이 어디로 가는지 보려면 카메라를 어디에 둘까요?", "", 2),
    ("왼발이 자꾸 흔들려요. ", "발 간격을 바꿔 볼까요?", "", 1),
    ("박자를 자주 놓쳐서 ", "기본 스텝을 다시 보고 싶어요.", " 주말 수업이에요.", 1),
    ("첫날. ", "양팔을 펼쳐서 돌리는 법을 배우고 싶어요.", "", 2),
    ("첫날. ", "박스를 아래에 받쳐서 올라가는 법을 배우고 싶어요.", "", 2),
    ("첫날. ", "운동 동작을 따라서 하는 법을 배우고 싶어요.", "", 2),
    ("중심을 자주 잃어서 ", "의자에 손을 대는 동작을 보고 싶어요.", " 수업은 토요일.", 1),
    ("수영할 때 손이 자꾸 벌어지는데 ", "핸드패들로 스컬링해서 저항을 느껴도 되나요?", "", 1),
    ("지난 상담 때는 발레 바 높이 문의함. ", "이번엔 제가 다리를 드는 방법을 배우고 싶어요.", "", 2),
])
def test_single_request_needs_confirmation_of_the_exact_source(before, question, after, index):
    args = records(before + question + after, index)
    assert not sequences.locate(*args)[0]["s"]
    assert recheck.review_keys(*args) == {"s"}
    msg = recheck.messages(args[0]["s"]["memo"], args[1][0]["raw"])
    assert json.loads(msg[-1]["content"]) == {
        "memo": before + question + after, "candidate": question, "start": len(before)}
    notes, status = recheck.locate(args[0], *map(iter, args[1:]), iter([confirmation(args)]))
    assert status["s"] == "rechecked"
    assert notes["s"] == {"before": before, "question": question, "after": after}


@pytest.mark.parametrize("memo", [
    "초보예요. 체조 동작을 해 보고 싶어요.",
    "초보예요. 동작을 같이 연습해 보고 싶어요.",
    "초보예요. 혼자 동작을 배워 두고 싶어요.",
    "초보예요. 유튜브로 스텝을 배워 보고 싶어요.",
    "초보예요. 운동으로 체중 감량 효과를 보고 싶어요.",
    "초보예요. 언제 운동할지 어디서 신청할지 알려 주세요.",
    "초보예요. 몇 시에 시작할지 어디서 만날지 알려 주세요.",
    "초보예요. 발을 언제 뗄지 어디서 연습할지 궁금.",
    "초보예요. 스틱 짚는 요령을 배우고 싶어요. 이건 예전 이야기예요.",
    "초보예요. 스틱 짚는 요령을 배우고 싶어요. 그때 동생이 한 이야기입니다.",
    "친구가 한 말입니다. 스틱 짚는 요령을 배우고 싶어요.",
    "아래는 지난 상담 기록입니다. 스틱 짚는 요령을 배우고 싶어요.",
    "초보예요. 스틱 짚는 요령을 배우고 싶어요. 친구의 말입니다.",
    "초보예요. 스틱 짚는 요령을 배우고 싶어요. 작년 상담 기록입니다.",
    "초보예요. 스틱 짚는 요령을 배우고 싶어요. 위 내용은 사실 미확인입니다.",
    "초보예요. 스틱 짚는 요령을 배우고 싶어요. 정정합니다. 그런 말 안 했어요.",
    "초보예요. 스틱 짚는 요령을 배우고 싶어요. 정정할게요. 스틱 말고 밴드요.",
    "초보예요. 친구가 스틱 짚는 요령을 배우고 싶대요.",
    "초보예요. 발을 딛는 순서를 배우고 싶었어요.",
    "초보예요. 스틱 짚는 요령을 배우고 싶어요. 아까 동생이 한 말이에요.",
    "초보예요. 스틱 짚는 요령을 배우고 싶어요. 질문은 취소합니다.",
    "초보예요. ‘스틱 짚는 요령을 배우고 싶어요’라고 했어요.",
    "초보예요. 운동 시간은 언제부터 재고 끝나면 다음 순서는 어디서 확인하죠?",
    "초보예요. 상체가 언제 기우는지 어떻게 확인하고 숨은 언제 쉴까요?",
    "초보예요. 손 위치는 어디인지, 발은 어떻게 놓는지 알려 주세요.",
    "초보예요. 호흡법을 배우고 싶어요. 스텝을 보고 싶어요.",
])
def test_no_rescue_of_goals_quotes_or_competing_requests(memo):
    args = records(memo)
    assert not recheck.review_keys(*args)
    assert not recheck.locate(*args, [])[0]["s"]


@pytest.mark.parametrize("memo,index", [
    ("말에 오를 때 어느 발부터 디디죠? 헬멧 끈 조절하는 법도 보고 싶어요. 오늘 승마 체험 왔어요.", 1),
    ("공기압은 어떻게 확인해요? 속도 유지 요령도 배워 가고 싶어요.", 1),
    ("발을 딛는 동작을 같이 연습해 보고 싶어요. 기록은 몇 번 남길까요?", 2),
    ("헤어핀 치는 손동작을 따라 해 보고 싶은데요. 라켓 줄은 언제 갈면 되나요?", 2),
    ("방향 바꾸는 걸 여기서 배워 가고 싶어요. 균형 연습은 얼마나 오래 하면 될까요?", 2),
    ("공기압은 어떻게 확인해요? 혼자 자전거 타는 요령도 여기서 배우고 싶어요.", 1),
    ("일어나는 법을 배워 두고 싶어요. 스키 길이는 뭘 기준으로 봐요?", 2),
])
def test_do_not_drop_an_additional_demonstration_request(memo, index):
    args = records(memo, index)
    assert sequences.locate(*args)[0]["s"]
    assert recheck.locate(*args, []) == ({"s": {}}, {"s": "multiple"})


def test_explicit_instruction_for_solo_exercise_keeps_the_existing_hold():
    args = records("공기압은 어떻게 확인해요? 혼자 운동할 때 다치지 않는 법도 선생님께 배우고 싶어요.", 1)
    assert not recheck.review_keys(*args)
    assert not recheck.locate(*args, [])[0]["s"]


def test_do_not_redirect_a_vote_from_practice_to_a_different_question():
    args = records("검도 초보예요. 머리 치는 동작을 단계별로 익혀 보고 싶어요. 손목 보호대는 어떤 기준으로 고르나요?", 2)
    assert not sequences.locate(*args)[0]["s"]
    assert not recheck.review_keys(*args)
    assert not recheck.locate(*args, [])[0]["s"]


@pytest.mark.parametrize("memo,index", [
    ("농구를 배워요. 슛은 몇 번 할까요? 점프 운동을 해 보고 싶어요.", 2),
    ("슛은 몇 번 할까요? 운동으로 체중 감량 효과를 보고 싶어요.", 1),
    ("슛은 몇 번 할까요? 배워 둔 동작을 집에서 혼자 해 보고 싶어요.", 1),
    ("슛은 몇 번 할까요? 집에서 혼자 동작을 익혀 보고 싶어요.", 1),
])
def test_an_intention_to_exercise_is_not_an_additional_request(memo, index):
    args = records(memo, index)
    assert recheck.locate(*args, []) == sequences.locate(*args)
    assert recheck.locate(*args, [])[0]["s"]["question"] == "슛은 몇 번 할까요?"


@pytest.mark.parametrize("index", [0, -1, 9, None])
def test_never_replace_an_explicit_abstention_or_invalid_choice(index):
    args = records("초보예요. 몸이 얼마나 기우는지 어떻게 확인할까요?", index)
    assert not recheck.review_keys(*args)
    assert not recheck.locate(*args, [])[0]["s"]


@pytest.mark.parametrize("raw", ["", "no", '{"index":0}', '{"index":-1}', '{"index":true}',
                                 '{"index":1,"index":1}', '{"index":2}', '{"index":1,"text":"추가"}'])
def test_nonaffirmative_review_preserves_the_hold(raw):
    args = records("초보예요. 스틱 짚는 요령을 배우고 싶어요.")
    assert recheck.locate(*args, [confirmation(args, raw)]) == sequences.locate(*args)


def test_verify_prompt_source_and_batch_before_recovery():
    args = records("초보예요. 스틱 짚는 요령을 배우고 싶어요.")
    valid = confirmation(args)
    for batch in ([], [valid, valid], [dict(valid, id="x")], [dict(valid, sha256="stale")],
                  [dict(valid, prompt="stale")], [dict(valid, raw=None)]):
        with pytest.raises(ValueError):
            recheck.locate(*args, batch)
    with pytest.raises(ValueError):
        recheck.locate(*records("초보예요. 스틱 짚는 요령을 배우고 싶어요.", 0), [valid])
