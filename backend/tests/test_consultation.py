import asyncio
import json

import httpx
import pytest

from backend.app import consultation as api
from backend.app.main import app


def test_only_verbatim_excerpts():
    data = dict.fromkeys(api.FIELDS, "")
    data.update(activity="산책", experience="수영", check="운동 허가")
    assert api.quotes("점심 산책", json.dumps(data)) == {"activity": "산책"}
    for invalid in ({**data, "selected": True}, {**data, "age": 21}, {}, [], None):
        with pytest.raises(ValueError):
            api.quotes("점심 산책", json.dumps(invalid))


def test_local_interview(monkeypatch):
    calls = []

    async def extract(text):
        calls.append(text)
        if text == "실패":
            raise TimeoutError
        return {"activity": text}

    monkeypatch.setattr(api, "extract", extract)

    async def check():
        origin = "http://127.0.0.1:5174"
        headers = {"origin": origin, "x-studio-local": "1", "content-type": "text/plain"}
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=origin) as client:
            async def send(text, **changes):
                return await client.post("/api/v1/consultation/excerpts", content=text.encode(),
                                         headers={**headers, **changes})
            assert (await send("걷기", origin="https://example.org")).status_code == 403
            assert (await send("걷기", **{"x-studio-local": ""})).status_code == 403
            assert (await send("내부 메모")).status_code == 422
            for text in ("사번 12345", "회원 코드 A77", "회원 ＩＤ 123", "직원아이디 99"):
                assert (await send(text)).status_code == 422
            assert (await send("가"*3000)).status_code == 413
            assert (await send(" ")).status_code == 400
            with api.slot:
                assert (await send("대기")).status_code == 429
            assert not calls
            failed = await send("실패")
            assert failed.status_code == 503 and "실패" not in failed.text
            ok = await send("산책")
            assert ok.json()["quotes"] == {"activity": "산책"}
            assert ok.headers["cache-control"] == "no-store"
            assert calls == ["실패", "산책"]

    asyncio.run(check())


@pytest.mark.parametrize("endpoint", ["excerpts", "wording"])
def test_disconnected_note_cancels_inference_before_other_route_can_start(monkeypatch, endpoint):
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
            return '{"topic":"ratio"}', api.MODEL

        monkeypatch.setattr(api, "generate", generate)
        origin = "http://127.0.0.1:5174"
        headers = {"origin": origin, "x-studio-local": "1", "content-type": "text/plain"}
        path = "/api/v1/consultation/" + endpoint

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
            pending = asyncio.create_task(getattr(api, endpoint)(request))
            await asyncio.wait_for(started.wait(), 1)
            assert (await topic()).status_code == 429
            disconnected.set()
            response = await asyncio.wait_for(pending, 1)
            assert response.status_code == 503 and response.body == b"{}"
            assert response.headers["cache-control"] == "no-store" and cleaned.is_set()
            assert (await topic()).json() == {"topic": "ratio", "model": api.MODEL}

    asyncio.run(check())
