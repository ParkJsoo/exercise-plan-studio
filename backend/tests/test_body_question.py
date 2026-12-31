import asyncio

import httpx
import pytest

from backend.app import consultation as api
from backend.app.main import app

ORIGIN = "http://127.0.0.1:8171"
PATH = "/api/v1/consultation/body-topic"


def post(text, origin=ORIGIN):
    async def run():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=ORIGIN) as client:
            return await client.post(PATH, content=text.encode(), headers={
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
