import hashlib
import json

import pytest

from evals import consultation_actions as actions, consultation_sequences as sequences
from evals import consultation_candidates as combo, consultation_clauses as clauses
from evals import consultation_requests as requests


def records(memo, index):
    def response(module):
        return {"id": "note", "raw": json.dumps({"index": index}), "prompt": module.prompt_digest(memo),
                "sha256": hashlib.sha256(memo.encode()).hexdigest()}

    cases = {"note": {"memo": memo}}
    base = [response(clauses)]
    second = [response(combo)] if combo.review_keys(cases, base) else []
    reviews = [response(requests)] if requests.review_keys(cases, base, second) else []
    return cases, base, second, reviews


@pytest.mark.parametrize("before,steps,tail,after", [
    ("멀리뛰기 기록이 늘 제자리라 ", "도움닫기를 하고 한 발로 도약하며 ", "반대편 무릎은 얼마나 높이 들어야 할까요?", ""),
    ("핸드볼 윙으로 뛰는데 ", "공을 받아서 ", "두 발을 차례로 디디고 점프슛 할 때 마지막 보폭을 얼마나 잡아요?", ""),
    ("", "턱을 당기고 등을 둥글게 말아서 ", "구를 때 손은 언제 떼나요?", " 첫날입니다."),
    ("플뢰레 입문반이고 ", "상대 칼을 패링해서 ", "바로 반격할 때 손목을 얼마나 돌리나요?", ""),
    ("첫날이에요. ", "공을 받아서 몸을 틀어서 ", "어디로 던지죠?", ""),
    ("첫날. ", "공을 받아서  ", "두 발을 디디고 몇 초 멈출까요?", "\r\n손은 번갈아 써요."),
    ("첫 수업. ", "벽을 짚고 발판에 올라 줄을 쥐어서 ", "두 발을 모을 때 시선은 어디로 향하나요?", ""),
    ("초보예요. ", "오른손, 왼손을 포개어서 ", "스틱을 밀 때 손 간격은 얼마죠?", ""),
    ("초보예요. ", "공을 받아서, ", "골대를 볼 때 어디에 서나요?", ""),
    ("첫날. ", "고개를 숙이고 등을 말아서 ", "구를 때 손은 언제 떼나요?", ""),
    ("초보예요. ", "발판에 올라 줄을 쥐어서 ", "공을 던질 때 시선은 어디에 두나요?", ""),
    ("첫날. ", "운동화 끈을 조이고 공을 받아서 ", "슛할 때 무릎은 어떻게 하나요?", ""),
    ("첫날. 발목을 다쳤고 ", "공을 받아서 ", "어디로 던지죠?", ""),
    ("처음엔 쉬었고 ", "공을 받아서 ", "어디로 던져야 하나요?", ""),
])
def test_restore_ordered_steps_with_their_objects(before, steps, tail, after):
    memo = before + steps + tail + after
    index = clauses.candidates(memo).index((len(before + steps), len(before + steps + tail))) + 1
    cases, *votes = records(memo, index)
    notes, status = sequences.locate(cases, *map(iter, votes))
    assert notes["note"] == {"before": before, "question": steps + tail, "after": after}
    assert status["note"] == "sequence"


@pytest.mark.parametrize("memo", [
    "첫 수업입니다. 어제 공을 받아서 어떻게 넘겼는지 확인해 주세요.",
    "첫 수업입니다. 코치가 공을 받아서 저는 어디에 서면 되나요?",
    "첫 수업입니다. 2주 전 팔을 다쳐서 언제 운동할까요?",
    "첫 수업입니다. 안내를 받아서 오늘은 어떤 운동을 할까요?",
    "첫 수업입니다. 안내를 받아서 공을 던질 때 어디를 보나요?",
    "첫날. 심한 감기를 앓아서 운동할 때 강도를 낮춰야 하나요?",
    "첫날. 주사를 맞아서 수영을 할 때 주의할 점은요?",
    "첫 수업입니다. 배트를 잡으라고 해서 어떻게 연습하나요?",
    "첫 수업입니다. 공을 놓쳐서 언제 다시 연습하나요?",
    "첫 수업입니다. 공을 받아서 어떻게 던져요? 쉬는 시간은요?",
    "첫 수업입니다. 공을 받아서 어디로 던지냐고 물어봤어요.",
    "첫 수업입니다. 공을 받아서\n어떻게 던질까요?",
    "공을 받아서 어떻게 던질까요?",
    "첫날. 주차권을 받아서 몇 시간 무료인가요?",
    "첫날. 공을 받아서; 스쿼트 할 때 어디를 보나요?",
    "첫날. 공을 받아서； 스쿼트 할 때 어디를 보나요?",
    "첫날. 수영을 배우는 중이고 스쿼트 할 때 어디를 보나요?",
    "첫날. 수영을 할 예정이고 스쿼트 할 때 어디를 보나요?",
    "첫날. 운동을 시작한 지 사흘이고 스쿼트 할 때 어디를 보나요?",
    "첫날. 운동을 쉬어서 다시 뛸 때 어디부터 시작하죠?",
    "첫날. 골반을 돌리다가 중심을 잃어서 스쿼트를 할 때 어떻게 서야 하나요?",
    "첫날. 상대 선수가 공을 받아서 저는 수비할 때 어디로 가나요?",
    "첫날. 5kg 아니고 3kg으로 바꿨어요. 언제 올려도 될까요?",
])
def test_preserve_blocked_requests_and_background(memo):
    args = records(memo, len(clauses.candidates(memo)))
    assert sequences.locate(*args) == actions.locate(*args)


@pytest.mark.parametrize("choice", [-1, 0, None, 99])
def test_action_chain_never_overrides_abstention(choice):
    args = records("첫날. 공을 받아서 몸을 돌릴 때 어떻게 서죠?", choice)
    assert not sequences.locate(*args)[0]["note"]


def test_recheck_record_identity_before_linking():
    cases, base, second, reviews = records("첫날. 공을 받아서 몸을 돌릴 때 어떻게 서죠?", 3)
    with pytest.raises(ValueError):
        sequences.locate(cases, base * 2, second, reviews)
    cases["note"]["memo"] = "첫날. 공을 받아서 몸을 돌릴 때 시선은 어디죠?"
    with pytest.raises(ValueError):
        sequences.locate(cases, base, second, reviews)
