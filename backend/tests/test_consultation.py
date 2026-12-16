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
