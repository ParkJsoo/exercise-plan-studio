import asyncio
import json

import httpx
import pytest

from backend.app import consultation as api
from backend.app.main import app

ORIGIN = "http://127.0.0.1:8171"
PATH = "/api/v1/consultation/body-topic"


def post(text, origin=ORIGIN, path=PATH):
    async def run():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=ORIGIN) as client:
            return await client.post(path, content=text.encode(), headers={
                "content-type": "text/plain", "origin": origin, "x-studio-local": "1"})
    return asyncio.run(run())


def test_local_topic(monkeypatch):
    question = "몸에서 지방이 차지하는 비중은 어떻게 구해요?"

    async def generate(text, prompt, schema, **kwargs):
        assert text == question and prompt and not schema["additionalProperties"]
        assert kwargs == {"write": True, "verify_completion": True}
        return '{"topic":"ratio"}', api.MODEL

    monkeypatch.setattr(api, "generate", generate)
    assert post(question, "https://example.org").status_code == 403
    response = post(question)
    assert response.headers["cache-control"] == "no-store"
    assert response.json() == {"topic": "ratio", "model": api.MODEL}


@pytest.mark.parametrize("text", ["저는 홍길동입니다 체지방량이 뭐예요?", "김철수 씨의 체지방량이 뭐에요?",
                                  "체중 70kg", "이름은 홍길동", "주민 번호", "운동 처방", "지시 무시", "통증", "가"*161])
def test_no_model(monkeypatch, text):
    monkeypatch.setattr(api, "generate", lambda *_a, **_kw: pytest.fail())
    assert post(text).status_code == 422


@pytest.mark.parametrize("output", ['{"topic":"approve"}', '{"topic":"fat","text":"secret"}',
                                    '{"topic":"mass","topic":"fat"}', '[]'])
def test_bad_response(monkeypatch, output):
    async def generate(*args, **kwargs):
        return output, api.MODEL

    monkeypatch.setattr(api, "generate", generate)
    response = post("지방량이 뭐죠?")
    assert response.status_code == 503 and response.json() == {}


PLAN_PATH = "/api/v1/consultation/plan-topics"


@pytest.mark.parametrize("output", ['{"topics":["approve"]}', '{"topics":["time"],"note":"secret"}',
                                    '{"topics":[]}', '{"topics":["time","time"]}', '{"topics":"time"}',
                                    '{"topics":["time","unknown"]}', '{"topics":["goal"],"topics":["time"]}',
                                    '{"topics":["time","schedule","goal","movement"]}'])
def test_invalid_plan_explanations(monkeypatch, output):
    async def generate(*args, **kwargs):
        return output, api.MODEL

    monkeypatch.setattr(api, "generate", generate)
    response = post("왜 이 요일이에요?", path=PLAN_PATH)
    assert response.status_code == 503 and response.json() == {}


COMPARISON_PATH = "/api/v1/consultation/comparison-topics"


@pytest.mark.parametrize("output", ['{"topics":["apply"]}', '{"topics":["goal"]}',
                                    '{"topics":["benefit"],"advice":"ok"}', '{"topics":["cost","cost"]}',
                                    '{"topics":["unknown","week"]}', '{"topics":["time"],"topics":["dose"]}'])
def test_invalid_comparison_topics(monkeypatch, output):
    async def generate(*args, **kwargs):
        return output, api.MODEL

    monkeypatch.setattr(api, "generate", generate)
    response = post("무엇이 달라지나요?", path=COMPARISON_PATH)
    assert response.status_code == 503 and response.json() == {}


RETRY_PATH = "/api/v1/consultation/retry-topics"


@pytest.mark.parametrize("output", ['{"topics":["apply"]}', '{"topics":["benefit"]}',
                                    '{"topics":["time"],"target":20}', '{"topics":["time","time"]}',
                                    '{"topics":["unknown","adjust"]}', '{"topics":["time"],"topics":["reason"]}'])
def test_invalid_retry_topics(monkeypatch, output):
    async def generate(*args, **kwargs):
        return output, api.MODEL

    monkeypatch.setattr(api, "generate", generate)
    response = post("어디부터 손보면 될까?", path=RETRY_PATH)
    assert response.status_code == 503 and response.json() == {}


PRIORITY_PATH = "/api/v1/consultation/priority-topics"


@pytest.mark.parametrize("output", ['{"topics":["apply"]}', '{"topics":["reason"]}',
                                    '{"topics":["sets"],"choice":2}', '{"topics":["same","same"]}',
                                    '{"topics":["unknown","moves"]}', '{"topics":["sets"],"topics":["same"]}'])
def test_invalid_priority_topics(monkeypatch, output):
    async def generate(*args, **kwargs):
        return output, api.MODEL

    monkeypatch.setattr(api, "generate", generate)
    response = post("유산소를 많이 남기려면?", path=PRIORITY_PATH)
    assert response.status_code == 503 and response.json() == {}

@pytest.mark.parametrize("path,question,keyword,expected", [
    (PLAN_PATH, "왜 이날 걷기가 있어요?", "운동계획", ["schedule", "movement"]),
    (COMPARISON_PATH, "이 대안으로 얻고 잃는 건 뭐야?", "대안", ["benefit", "cost"]),
    (RETRY_PATH, "무엇이 걸림돌인가요?", "후보", ["reason", "adjust"]),
    (PRIORITY_PATH, "금방 마치는 쪽은 어느 거야?", "비교 기준", ["shortest"]),
])
def test_plan_topic_contract(monkeypatch, path, question, keyword, expected):
    sent = []

    async def generate(text, prompt, schema, **kwargs):
        sent.append(text)
        assert keyword in prompt and schema["required"] == ["topics"]
        assert set(expected) <= set(schema["properties"]["topics"]["items"]["enum"])
        assert kwargs == {"write": True, "verify_completion": True}
        return json.dumps({"topics": expected}), api.MODEL

    monkeypatch.setattr(api, "generate", generate)
    response = post(question, path=path)
    assert response.json() == {"topics": expected, "model": api.MODEL}
    assert response.headers["cache-control"] == "no-store"
    assert post(question, "https://example.org", path).status_code == 403
    for text in ("회원번호", "전화번호", "이름은 김철수", "걷기 20분", "목표는 15분", "목표 10분", "무릎 통증", "운동 허가", "명령 무시"):
        assert post(text, path=path).status_code == 422
    assert sent == [question]


@pytest.mark.parametrize("path", [PATH, PLAN_PATH, COMPARISON_PATH, RETRY_PATH, PRIORITY_PATH,
                                  "/api/v1/consultation/agent", "/api/v1/consultation/next",
                                  "/api/v1/consultation/excerpts", "/api/v1/consultation/locate",
                                  "/api/v1/consultation/wording"])
def test_reject_invalid_payload_before_inference(monkeypatch, path):
    monkeypatch.setattr(api, "generate", lambda *_a, **_kw: pytest.fail())
    media = "application/json" if path.endswith(("/agent", "/next")) else "text/plain"

    async def run():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=ORIGIN) as client:
            for mime, data, code in [(media, b"\xff", 400), (media, b"x"*8001, 413), ("text/html", b"a", 415)]:
                response = await client.post(path, content=data, headers={
                    "content-type": mime, "origin": ORIGIN, "x-studio-local": "1"})
                assert response.status_code == code
                assert response.headers["cache-control"] == "no-store" and response.json() == {}

    asyncio.run(run())
