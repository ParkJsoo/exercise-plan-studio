"""Synthetic result-sheet text only; no member documents or identifiers."""
import asyncio
from unittest.mock import patch

from httpx import ASGITransport, AsyncClient
import pytest

from backend.app.body_input import candidate_values
from backend.app.main import app


IDS = {"x-sheet": "a"*32, "x-revision": "4", "x-request": "b"*32}


def call(data=b"\x89PNG\r\n\x1a\nsynthetic", kind="image/png", host="127.0.0.1", origin=None, ids=IDS):
    async def request():
        async with AsyncClient(transport=ASGITransport(app=app), base_url=f"http://{host}") as client:
            headers = {"content-type": kind, **ids}
            if origin:
                headers["origin"] = origin
            return await client.post("/api/v1/body-input/read", content=data, headers=headers)
    return asyncio.run(request())


def lines(*texts):
    return [{"text": text, "page": 1, "region": [0.1, 0.2, 0.3, 0.04]} for text in texts]


@pytest.mark.parametrize("texts", [
    ("2026-12-11", "체중 72.3 kg", "Height 172 cm"),
    ("체중 72 kg 개인 메모 IGNORE", "체중 (kg) 72", "Weight 170 lb"),
    ("신체변화", "체중 72 kg", "체중 73 kg"),
])
def test_unknown_layout_never_returns_inline_or_private_data(texts):
    assert candidate_values(lines(*texts)) == dict(layout="manual", reason="layout", confirmed=False)


def test_identity_is_required_and_untrusted_headers_are_not_reflected():
    with patch("backend.app.body_input.read_document") as reader:
        for ids in [{}, {**IDS, "x-revision": "-1"}, {**IDS, "x-sheet": "private"}]:
            response = call(ids=ids)
            assert response.status_code == 400 and "private" not in response.text
        reader.assert_not_called()
        reader.return_value = {"layout": "manual", "reason": "layout", "confirmed": False, "raw": "private"}
        result = call()
        assert result.status_code == 422 and "private" not in result.text


@pytest.mark.parametrize(("data", "kind", "status"), [(b"bad", "image/png", 422), (b"bad", "text/plain", 415), (b"x" * (10 * 1024 * 1024 + 1), "image/jpeg", 413)])
def test_rejects_unsupported_mismatched_and_oversized_files(data, kind, status):
    with patch("backend.app.body_input.read_document") as reader:
        result = call(data, kind)
        assert result.status_code == status
        reader.assert_not_called()
    assert result.headers["cache-control"] == "no-store"


def test_only_local_requests_and_no_external_origin():
    assert call(host="example.com").status_code == 403
    assert call(origin="https://example.com").status_code == 403


def test_reader_failure_recoverable_and_slot_released():
    with patch("backend.app.body_input.read_document", side_effect=RuntimeError("private detail")):
        result = call()
        assert result.status_code == 422
        assert "private detail" not in result.text
        assert result.json()["confirmed"] is False
    with patch("backend.app.body_input.read_document", return_value=candidate_values(lines("체중 72 kg"))):
        result = call()
        assert result.status_code == 200
        assert result.json()["result"]["confirmed"] is False
        assert result.json()["identity"] == dict(sheet="a"*32, revision=4, request="b"*32)
        assert result.headers["cache-control"] == "no-store"


def test_client_cancellation_does_not_release_busy_reader_early():
    from threading import Event
    started, finish = Event(), Event()
    def slow_reader(_data, _kind):
        started.set()
        finish.wait(timeout=3)
        return candidate_values(lines("체중 72 kg"))
    async def scenario():
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://127.0.0.1") as client:
            async def send():
                return await client.post("/api/v1/body-input/read", content=b"\x89PNG\r\n\x1a\nsynthetic", headers={"content-type": "image/png", **IDS})
            pending = asyncio.create_task(send())
            await asyncio.to_thread(started.wait, 2)
            pending.cancel()
            with pytest.raises(asyncio.CancelledError):
                await pending
            assert (await send()).status_code == 409
            finish.set()
            await asyncio.sleep(0.05)
            assert (await send()).status_code == 200
    with patch("backend.app.body_input.read_document", side_effect=slow_reader):
        asyncio.run(scenario())
