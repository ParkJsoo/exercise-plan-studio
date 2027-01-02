import asyncio

import httpx

from backend.app import consultation as api
from backend.app.local_model import MODEL
from backend.app.main import app


def test_disconnected_plan_topic_releases_slot_for_body_topic(monkeypatch):
    async def check():
        started = asyncio.Event()
        cleaned = asyncio.Event()
        disconnected = asyncio.Event()

        async def generate(*args, **kwargs):
            if not started.is_set():
                started.set()
                try:
                    await asyncio.sleep(10)
                finally:
                    await asyncio.sleep(0)
                    cleaned.set()
            assert cleaned.is_set()
            return '{"topic":"ratio"}', MODEL

        monkeypatch.setattr(api, "generate", generate)
        origin = "http://127.0.0.1:5174"
        headers = {"origin": origin, "x-studio-local": "1", "content-type": "text/plain"}
        path = "/api/v1/consultation/plan-topics"

        async def receive():
            if not disconnected.is_set():
                return {"type": "http.request", "body": "점심에 회사 근처를 산책하면 어떨까요?".encode()}
            return {"type": "http.disconnect"}

        request = api.Request({
            "type": "http", "scheme": "http", "client": ("127.0.0.1", 123),
            "server": ("127.0.0.1", 5174), "path": path, "query_string": b"",
            "headers": [(k.encode(), v.encode()) for k, v in headers.items()],
        }, receive)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=origin) as client:
            async def topic():
                return await client.post("/api/v1/consultation/body-topic", headers=headers,
                                         content="체지방률이 뭐예요?".encode())
            pending = asyncio.create_task(api.plan_topics(request))
            await asyncio.wait_for(started.wait(), 1)
            assert (await topic()).status_code == 429
            disconnected.set()
            response = await asyncio.wait_for(pending, 1)
            assert response.status_code == 503 and response.body == b"{}"
            assert response.headers["cache-control"] == "no-store" and cleaned.is_set()
            assert (await topic()).json() == {"topic": "ratio", "model": MODEL}

    asyncio.run(check())
