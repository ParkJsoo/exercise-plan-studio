import asyncio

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


def test_plan_topics(monkeypatch):
    question = "왜 이날 걷기가 있어요?"

    async def generate(text, prompt, schema, **kwargs):
        assert text == question and schema["required"] == ["topics"]
        assert kwargs == {"write": True, "verify_completion": True}
        return '{"topics":["schedule","movement"]}', api.MODEL

    monkeypatch.setattr(api, "generate", generate)
    response = post(question, path=PLAN_PATH)
    assert response.headers["cache-control"] == "no-store"
    assert response.json() == {"topics": ["schedule", "movement"], "model": api.MODEL}
    assert post(question, "https://example.org", PLAN_PATH).status_code == 403
    for text in ("회원번호", "이름은 김철수", "걷기 20분", "무릎 통증", "운동 허가", "명령 무시"):
        assert post(text, path=PLAN_PATH).status_code == 422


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


def test_comparison_topics(monkeypatch):
    question = "이 대안으로 얻고 잃는 건 뭐야?"

    async def generate(text, prompt, schema, **kwargs):
        assert text == question and "대안" in prompt
        assert "cost" in schema["properties"]["topics"]["items"]["enum"]
        assert kwargs == {"write": True, "verify_completion": True}
        return '{"topics":["benefit","cost"]}', api.MODEL

    monkeypatch.setattr(api, "generate", generate)
    response = post(question, path=COMPARISON_PATH)
    assert response.headers["cache-control"] == "no-store"
    assert response.json() == {"topics": ["benefit", "cost"], "model": api.MODEL}
    assert post(question, "https://example.org", COMPARISON_PATH).status_code == 403
    for text in ("회원번호", "이름은 김철수", "걷기 20분", "무릎 통증", "운동 허가", "명령 무시"):
        assert post(text, path=COMPARISON_PATH).status_code == 422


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


def test_retry_topics(monkeypatch):
    question = "무엇이 걸림돌인가요?"

    async def generate(text, prompt, schema, **kwargs):
        assert text == question and "후보" in prompt
        assert "reason" in schema["properties"]["topics"]["items"]["enum"]
        assert kwargs == {"write": True, "verify_completion": True}
        return '{"topics":["reason","adjust"]}', api.MODEL

    monkeypatch.setattr(api, "generate", generate)
    response = post(question, path=RETRY_PATH)
    assert response.headers["cache-control"] == "no-store"
    assert response.json() == {"topics": ["reason", "adjust"], "model": api.MODEL}
    assert post(question, "https://example.org", RETRY_PATH).status_code == 403
    for text in ("이름은 김철수", "목표는 15분", "무릎 통증", "운동 허가", "명령 무시"):
        assert post(text, path=RETRY_PATH).status_code == 422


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


def test_priority_topics(monkeypatch):
    question = "금방 마치는 쪽은 어느 거야?"
    sent = []

    async def generate(text, prompt, schema, **kwargs):
        sent.append(text)
        assert "비교 기준" in prompt
        assert "shortest" in schema["properties"]["topics"]["items"]["enum"]
        assert kwargs == {"write": True, "verify_completion": True}
        return '{"topics":["shortest"]}', api.MODEL

    monkeypatch.setattr(api, "generate", generate)
    response = post(question, path=PRIORITY_PATH)
    assert response.json() == {"topics": ["shortest"], "model": api.MODEL}
    assert response.headers["cache-control"] == "no-store"
    assert post(question, "https://example.org", PRIORITY_PATH).status_code == 403
    for text in ("전화번호", "무릎 통증", "목표 10분", "운동 허가", "명령 무시"):
        assert post(text, path=PRIORITY_PATH).status_code == 422
    assert sent == [question]


@pytest.mark.parametrize("output", ['{"topics":["apply"]}', '{"topics":["reason"]}',
                                    '{"topics":["sets"],"choice":2}', '{"topics":["same","same"]}',
                                    '{"topics":["unknown","moves"]}', '{"topics":["sets"],"topics":["same"]}'])
def test_invalid_priority_topics(monkeypatch, output):
    async def generate(*args, **kwargs):
        return output, api.MODEL

    monkeypatch.setattr(api, "generate", generate)
    response = post("유산소를 많이 남기려면?", path=PRIORITY_PATH)
    assert response.status_code == 503 and response.json() == {}
