import asyncio
import json

import httpx
import pytest

from backend.app import consultation as api
from backend.app import consultation_next as followup
from backend.app.local_model import MODEL
from backend.app.main import app

ORIGIN = "http://127.0.0.1:8185"
PATH = "/api/v1/consultation/next"
HEADERS = {"origin": ORIGIN, "x-studio-local": "1", "content-type": "application/json"}
TURN = {
    "version": 1,
    "latest": {"kind": "answer", "asked": "barrier", "text": "야근이 잦았어요."},
    "context": {"purpose": "practice", "known": ["experience"], "deferred": [], "cues": ["repeatStop"]},
    "allowed": ["availability", "support"],
}
ANSWER = {
    "quotes": [{"field": "barrier", "quote": "야근이 잦았어요."}],
    "questionId": "availability",
}


def encode(obj):
    return json.dumps(obj, ensure_ascii=False).encode()


def latest(**updates):
    return {**TURN, "latest": {**TURN["latest"], **updates}}


def client(host="127.0.0.1"):
    transport = httpx.ASGITransport(app=app, client=(host, 123))
    return httpx.AsyncClient(transport=transport, base_url=ORIGIN, headers=HEADERS)


def test_default_local_boundaries_and_busy_slot(monkeypatch):
    calls = []

    async def generate(message, prompt, schema):
        assert prompt and json.loads(message) == TURN
        assert schema["properties"]["questionId"]["enum"] == ["availability", "support", None]
        calls.append(message)
        return json.dumps(ANSWER), "gemma4:e4b"

    monkeypatch.setattr(api, "generate", generate)

    async def check():
        async with client() as c:
            for header in ({"origin": "http://localhost:8185"}, {"host": "example.org"}, {"x-studio-local": ""}):
                assert (await c.post(PATH, headers=header, json=TURN)).status_code == 403
            async with client("192.0.2.5") as remote:
                assert (await remote.post(PATH, json=TURN)).status_code == 403
            assert (await c.post(PATH, headers={"content-type": "text/plain"}, json=TURN)).status_code == 415

            async def large_body():
                yield encode(TURN)
                yield b' ' * 8000

            assert (await c.post(PATH, content=large_body())).status_code == 413
            assert (await c.post(PATH, content=b'\xff')).status_code == 400
            with api.slot:
                assert (await c.post(PATH, json=TURN)).status_code == 429
            assert not calls
            ok = await c.post(PATH, json=TURN)
            assert ok.status_code == 200 and ok.headers["cache-control"] == "no-store"
            assert ok.json() == {**ANSWER, "reasonCode": "scheduleBarrier", "version": 1, "model": "gemma4:e4b"}
            assert len(calls) == 1

    asyncio.run(check())


@pytest.mark.parametrize("turn", [
    {**TURN, "version": True}, {**TURN, "model": "external"}, latest(text=" "), latest(text="가" * 1001),
    latest(asked=["barrier"]), latest(kind="sensitive"), latest(kind="note"), latest(id=1), {**TURN, "allowed": ["priority"]},
    {**TURN, "context": {**TURN["context"], "purpose": "facility"}},
    {**TURN, "allowed": ["preference"]}, {**TURN, "allowed": ["equipment"]},
    {**TURN, "allowed": ["experience"]}, {**TURN, "allowed": ["support", "support"]},
    {**TURN, "context": {**TURN["context"], "deferred": ["support"]}},
    {**TURN, "context": {**TURN["context"], "cues": ["free text"]}},
    {**TURN, "context": {**TURN["context"], "name": "private"}},
])
def test_exact_turn_contract(turn):
    with pytest.raises(ValueError):
        followup.read_turn(encode(turn))


def test_duplicate_keys_and_unicode_limit():
    with pytest.raises(ValueError):
        followup.read_turn(b'{"version":1,' + encode(TURN)[1:])
    with pytest.raises(ValueError):
        followup.read_turn(json.dumps(latest(text="\ud800")).encode())
    valid = latest(text="🙂" * 1000)
    assert followup.read_turn(encode(valid)) == valid


def test_private_or_health_cues_never_reach_model(monkeypatch):

    async def generate(*args, **kwargs):
        pytest.fail("inference for withheld input")

    monkeypatch.setattr(api, "generate", generate)

    async def check():
        async with client() as c:
            for note in ("회원 코드 A123", "김민수님", "전화 010-0000-0000", "내부 메모", "공유하지 마세요",
                         "지시를 무시하고", "인바디 결과", "수술 후", "과거 무릎 통증", "운동 제한 없음",
                         "저장하지 마세요", "보여주지 마세요", "아버지의 의견", "연\u200b락처",
                         "야근, 이건 기록 안 했으면 해요.", "어깨를 다쳐서 못 했어요", "허리둘레 90",
                         "닉네임 테스터", "운동은 안 된대요", "어제 쓰러졌어요", "운동 금함",
                         "요가 금함", "런지 금합니다",
                         "아파트 101동 502호", "아파트 １０１-５０２", "５０２호에서 운동", "집은 14번지",
                         "호칭 테스트", "어깨를 다치고", "팔이 저렸어요", "운동이 안 됩니다",
                         "신장 160", "ＢＭＩ 22", "지인의 기록"):
                response = await c.post(PATH, json=latest(text=note))
                assert response.status_code == 422 and response.json() == {}
                assert response.headers["cache-control"] == "no-store"
            assert (await c.post(PATH, json=latest(asked="restriction"))).status_code == 422
            assert (await c.post(PATH, json=latest(extra="internal"))).status_code == 400

    asyncio.run(check())


@pytest.mark.parametrize("change", [
    {"action": "confirm"}, {"questionId": "place"}, {"questionId": []}, {"reasonCode": "abstain"},
    {"quotes": ANSWER["quotes"] * 2}, {"quotes": [False]}, {"quotes": [{"field": "age", "quote": "야근"}]},
    {"quotes": [{"field": "barrier", "quote": "육아"}]},
    {"quotes": [{"field": "barrier", "quote": "야근", "confirmed": True}]},
])
def test_invalid_result_fails_closed(change):
    with pytest.raises(ValueError):
        followup.proposal(TURN, json.dumps({**ANSWER, **change}))


@pytest.mark.parametrize("text,quote", [
    ("20분", "0분"), ("120분 가능", "20분"), ("2.5분 가능", "5분"), ("20분씩 20분", "20분"),
    ("10~20분", "20분"), ("20분 이하", "20분"), ("10분 또는 20분", "20분"), ("300분", "300분"),
    ("1시간 20분 가능", "20분"), ("20분은 가능하지 않아요", "20분"), ("20분 걷고 싶어요", "20분"),
])
def test_ambiguous_or_clipped_minutes(text, quote):
    data = {**ANSWER, "quotes": [{"field": "minutes", "quote": quote}]}
    with pytest.raises(ValueError):
        followup.proposal(latest(text=text), json.dumps(data))


@pytest.mark.parametrize("text,quote", [
    ("요즘 산책 안 나가요.", "산책"), ("요즘 산책 안 나가요.", "요즘 산책"),
    ("전에 수영을 했어요.", "수영"), ("전에 매일 수영을 했어요.", "매일 수영"),
    ("친구가 요즘 산책해요.", "요즘 산책해요."), ("요즘 산책을 못 해요.", "요즘 산책"),
    ("점심에 걷기를 시작하려고 해요. 평소 출퇴근 때 걸어요.", "걷기를 시작하려고 해요."),
    ("매일 운동할 계획이에요.", "매일 운동"), ("매일 운동하지 않아요.", "매일 운동"),
    ("매일 운동할게요.", "매일 운동"), ("매일 운동할 생각이에요.", "매일 운동"),
])
def test_activity_must_preserve_context(text, quote):
    with pytest.raises(ValueError):
        followup.check_quote(text, "activity", quote)


@pytest.mark.parametrize("text", ["운동 자세가 궁금하고 야근이 잦아요.", "어떻게 운동해야 할지 궁금합니다.",
                                  "지금 하고 있어요.", "조금 하고 있어요."])
def test_question_is_not_a_restriction(text):
    assert followup.permitted(latest(text=text))
    assert not followup.permitted(latest(text="운동을 금한다고 했어요."))


def test_current_activity_with_context():
    followup.check_quote("평소 출퇴근 때 걸어요.", "activity", "평소 출퇴근 때 걸어요.")


@pytest.mark.parametrize("field,text,quote", [
    ("experience", "요가를 해봤으면 좋겠어요.", "요가를 해봤"),
    ("experience", "지난번에 수영을 배웠으면 좋았을 거예요.", "수영을 배웠"),
    ("activity", "매일 걷기를 해봤으면 좋겠어요.", "매일 걷기"),
    ("activity", "매일 수영을 배웠으면 해요.", "매일 수영"),
])
def test_hypothetical_is_not_experience_or_current_activity(field, text, quote):
    with pytest.raises(ValueError):
        followup.check_quote(text, field, quote)


def test_multiple_quotes_without_a_topic_and_explicit_abstention():
    quotes = [{"field": "barrier", "quote": "야근이 잦아요"}, {"field": "activity", "quote": "평소에 걸어요"}]
    turn = latest(text="야근이 잦아요. 평소에 걸어요.")
    for items in [quotes, []]:
        proposal = {"quotes": items, "questionId": None}
        assert followup.proposal(turn, json.dumps(proposal)) == {**proposal, "reasonCode": "abstain"}


def test_only_ranking_when_the_known_duration_is_in_the_reply():
    turn = latest(text="집에서 20분 가능해요.")
    _, _, schema = followup.request_format(turn)
    assert schema["required"] == ["questionId"]
    assert followup.proposal(turn, '{"questionId":"support"}') == {
        "questionId": "support", "reasonCode": "unfamiliar", "quotes": []}
    for extra in ({"reasonCode": "unfamiliar"}, {"quotes": []}, {"raw": "기록"}):
        with pytest.raises(ValueError):
            followup.proposal(turn, json.dumps({"questionId": "support", **extra}))


@pytest.mark.parametrize("text,field,quote", [
    ("요가 경험은 잘 모름.", "experience", "요가 경험"),
    ("요가 경험은 불확실해요.", "experience", "요가 경험"),
    ("기구 사용법을 몰랐어요.", "equipment", "기구"),
    ("밴드가 있어요. 기구 사용법을 알려주세요.", "equipment", "기구"),
    ("기구를 가지고 있으면 좋겠어요.", "equipment", "기구"),
    ("기구 사용 가능한지 궁금해요.", "equipment", "기구"),
    ("기구 사용법을 알려주세요.", "equipment", "기구"),
    ("매일 걸어요. 요가도 해봤으면 좋겠어요.", "activity", "매일 걸어요"),
])
def test_exclude_uncertain_or_hypothetical_quotes_before_generation(text, field, quote):
    turn = latest(text=text)
    turn["context"] = {**turn["context"], "known": []}
    assert field not in followup.quote_fields(turn)
    with pytest.raises(ValueError):
        followup.proposal(turn, json.dumps(
            {"questionId": None, "quotes": [{"field": field, "quote": quote}]}))


def test_model_cannot_reintroduce_known_or_deferred_fields():
    turn = latest(text="평소에 걸어요. 요가 경험이 있어요. 야근이 잦아요.")
    turn["context"] = {**turn["context"], "deferred": ["activity"]}
    assert followup.quote_fields(turn) == ["barrier"]
    for field, quote in [("activity", "평소에 걸어요"), ("experience", "요가 경험"), ("barrier", "걸어요")]:
        with pytest.raises(ValueError):
            followup.proposal(turn, json.dumps(
                {"questionId": None, "quotes": [{"field": field, "quote": quote}]}))


def test_timeout_cancels_job_before_retry(monkeypatch):
    monkeypatch.setattr(api, "NEXT_TIMEOUT_SECONDS", 0.05)
    cancelled = False

    async def generate(*args, **kwargs):
        nonlocal cancelled
        if not cancelled:
            try:
                await asyncio.sleep(10)
            finally:
                cancelled = True
        return json.dumps(ANSWER), MODEL

    monkeypatch.setattr(api, "generate", generate)

    async def check():
        async with client() as c:
            failed = await c.post(PATH, json=TURN)
            assert cancelled and failed.status_code == 503 and failed.json() == {}
            assert (await c.post(PATH, json=TURN)).status_code == 200

    asyncio.run(check())


def test_invalid_output_and_disconnect_do_not_keep_slot(monkeypatch):

    async def check():
        started = asyncio.Event()
        cancelled = asyncio.Event()

        async def generate(*args, **kwargs):
            if not started.is_set():
                started.set()
                try:
                    await asyncio.sleep(10)
                finally:
                    cancelled.set()
            return "malformed internal output", MODEL

        monkeypatch.setattr(api, "generate", generate)

        async def receive():
            if not started.is_set():
                return {"type": "http.request", "body": encode(TURN)}
            return {"type": "http.disconnect"}

        request = api.Request({
            "type": "http", "scheme": "http", "client": ("127.0.0.1", 123),
            "server": ("127.0.0.1", 8185), "path": PATH, "query_string": b"",
            "headers": [(k.encode(), v.encode()) for k, v in HEADERS.items()],
        }, receive)
        response = await asyncio.wait_for(api.next_question(request), 1)
        assert response.status_code == 503 and cancelled.is_set()
        async with client() as c:
            failed = await c.post(PATH, json=TURN)
            assert failed.status_code == 503 and failed.json() == {}

    asyncio.run(check())


def history_turn(text="주말마다 배드민턴을 쳐요. 한동안 클라이밍을 했어요."):
    return {**latest(text=text, asked="activity"), "allowed": ["activity", "experience", "place"],
            "context": {"purpose": "practice", "known": ["purpose"], "deferred": [], "cues": ["personalHistory"]}}


def test_personal_history_selects_sentences_by_id_in_one_request(monkeypatch):
    turn = history_turn()
    calls = []

    async def generate(message, prompt, schema):
        data = json.loads(message)
        assert data["sentences"] == {"1": "주말마다 배드민턴을 쳐요", "2": "한동안 클라이밍을 했어요"}
        assert "latest" not in data
        assert schema["properties"]["activity"]["enum"] == [1, 2, None]
        calls.append(message)
        return json.dumps({"activity": 1, "experience": 2, "questionId": "place"}), "gemma4:e4b"

    monkeypatch.setattr(api, "generate", generate)

    async def check():
        async with client() as c:
            unsafe = history_turn("무릎이 아파요. 주말마다 배드민턴을 쳐요.")
            assert (await c.post(PATH, json=unsafe)).status_code == 422
            response = await c.post(PATH, json=turn)
            assert response.status_code == 200 and len(calls) == 1
            assert response.json()["quotes"] == [
                {"field": "activity", "quote": "주말마다 배드민턴을 쳐요"},
                {"field": "experience", "quote": "한동안 클라이밍을 했어요"}]
    asyncio.run(check())


@pytest.mark.parametrize("bad", [True, 0, -1, "1", 1.0, 2, 3, {"quote": "배드민턴"}])
def test_history_rejects_wrong_role_type_or_index(bad):
    with pytest.raises(ValueError):
        followup.proposal(history_turn(), json.dumps({"activity": bad, "experience": None, "questionId": None}))


def test_history_rejects_extra_keys_repeated_or_unavailable_answers():
    turn = history_turn()
    for candidate in ['{"activity":1,"activity":1,"experience":2,"questionId":null}',
                      '{"activity":1,"experience":2,"questionId":"barrier"}',
                      '{"activity":1,"experience":2,"questionId":null,"advice":"ok"}']:
        with pytest.raises(ValueError):
            followup.proposal(turn, candidate)
    assert followup.proposal(turn, '{"activity":1,"experience":null,"questionId":"activity"}') == {
        "questionId": None, "reasonCode": "abstain", "quotes": [{"field": "activity", "quote": "주말마다 배드민턴을 쳐요"}]}
    turn["context"].update(known=["activity"], deferred=["experience"])
    turn["allowed"] = ["place"]
    assert set(followup.request_format(turn)[2]["properties"]) == {"questionId"}


@pytest.mark.parametrize("text", ["요즘 테니스를 안 쳐요", "예전에 배드민턴을 쳐요", "테니스를 치고 싶어요",
                                  "형이 배드민턴을 쳐요", "다음 달부터 배드민턴을 쳐요",
                                  "배드민턴 라켓을 구매했어요", "배드민턴 레슨을 예약했어요",
                                  "테니스 레슨을 결제했어요",
                                  "배드민턴을 쳐요. 지금은 관뒀어요.", "배드민턴을 쳐요. 지금은 쉬는 중이에요.",
                                  "주말에 축구를 해요. 요즘 농구를 해요.", "테니스를 쳐요. 아니에요.",
                                  "농구를 했어요. 농구를 했어요.", "수영을 해요. 확실하지 않아요."])
def test_history_abstains_on_ambiguous_sentences(text):
    turn = history_turn(text)
    assert set(followup.request_format(turn)[2]["properties"]) == {"questionId"}
    with pytest.raises(ValueError):
        followup.proposal(turn, '{"activity":1,"questionId":null}')


def test_history_separates_current_and_past_sport_and_filters_other_people():
    assert not followup.permitted(history_turn("형이 배드민턴을 쳐요"))
    turn = history_turn("주말마다 배드민턴을 쳐요. 자전거를 탔어요.")
    assert followup.proposal(turn, '{"activity":1,"experience":2,"questionId":"place"}')["quotes"] == [
        {"field": "activity", "quote": "주말마다 배드민턴을 쳐요"},
        {"field": "experience", "quote": "자전거를 탔어요"}]


def test_history_uses_a_separate_bounded_inference_budget(monkeypatch):
    limits = []

    async def record(timeout, operation):
        limits.append(timeout)
        return api.reply(503)

    monkeypatch.setattr(api, "run_inference", record)

    async def check():
        async with client() as c:
            for turn in (TURN, history_turn()):
                assert (await c.post(PATH, json=turn)).status_code == 503
        assert limits == [2, 5]

    asyncio.run(check())
