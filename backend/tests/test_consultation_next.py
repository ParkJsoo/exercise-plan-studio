import asyncio
import json

import httpx
import pytest

from backend.app import consultation as api
from backend.app import consultation_next as followup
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
    "questionId": "availability", "reasonCode": "scheduleBarrier",
}


def encode(obj):
    return json.dumps(obj, ensure_ascii=False).encode()


def latest(**updates):
    return {**TURN, "latest": {**TURN["latest"], **updates}}


def client(host="127.0.0.1"):
    transport = httpx.ASGITransport(app=app, client=(host, 123))
    return httpx.AsyncClient(transport=transport, base_url=ORIGIN, headers=HEADERS)


def test_explicit_opt_in_local_boundaries_and_busy_slot(monkeypatch):
    monkeypatch.delenv("STUDIO_GUIDED_INTERVIEW", raising=False)
    calls = []

    async def generate(message, prompt, schema, *, write):
        assert write and prompt and json.loads(message) == TURN
        assert schema["properties"]["questionId"]["enum"] == ["availability", "support", None]
        calls.append(message)
        return json.dumps(ANSWER), "gemma4:e4b"

    monkeypatch.setattr(api, "generate", generate)

    async def check():
        async with client() as c:
            response = await c.post(PATH, json=TURN)
            assert response.status_code == 404 and response.headers["cache-control"] == "no-store"
            monkeypatch.setenv("STUDIO_GUIDED_INTERVIEW", "1")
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
            assert ok.json() == {**ANSWER, "version": 1, "model": "gemma4:e4b"}
            assert len(calls) == 1

    asyncio.run(check())


@pytest.mark.parametrize("turn", [
    {**TURN, "version": True}, {**TURN, "model": "external"}, latest(text=" "), latest(text="가" * 1001),
    latest(asked=["barrier"]), latest(kind="sensitive"), latest(id=1), {**TURN, "allowed": ["priority"]},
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
    monkeypatch.setenv("STUDIO_GUIDED_INTERVIEW", "1")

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
    quote = {"field": "minutes", "quote": "20분"}
    place = {"field": "place", "quote": "집"}
    turn = latest(text="집에서 20분 가능해요.")
    for quotes in ([quote, place], []):
        proposal = {"quotes": quotes, "questionId": None, "reasonCode": "abstain"}
        assert followup.proposal(turn, json.dumps(proposal)) == proposal


def test_timeout_cancels_job_before_retry(monkeypatch):
    monkeypatch.setenv("STUDIO_GUIDED_INTERVIEW", "1")
    monkeypatch.setattr(api, "NEXT_TIMEOUT_SECONDS", 0.05)
    cancelled = False

    async def generate(*args, **kwargs):
        nonlocal cancelled
        if not cancelled:
            try:
                await asyncio.sleep(10)
            finally:
                cancelled = True
        return json.dumps(ANSWER), api.MODEL

    monkeypatch.setattr(api, "generate", generate)

    async def check():
        async with client() as c:
            failed = await c.post(PATH, json=TURN)
            assert cancelled and failed.status_code == 503 and failed.json() == {}
            assert (await c.post(PATH, json=TURN)).status_code == 200

    asyncio.run(check())


def test_invalid_output_and_disconnect_do_not_keep_slot(monkeypatch):
    monkeypatch.setenv("STUDIO_GUIDED_INTERVIEW", "1")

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
            return "malformed internal output", api.MODEL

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
