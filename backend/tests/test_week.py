import asyncio
import json
from unittest.mock import patch

from httpx import ASGITransport, AsyncClient
import pytest

from backend.app import week_api as api
from backend.app.main import app

INPUT = dict(identity=dict(sheet="a"*32, revision=4, request="b"*32, version="week-1"),
             focus="허벅지 근비대", alternative="lower")


def call(data, origin="http://127.0.0.1"):
    async def send():
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://127.0.0.1") as client:
            return await client.post("/api/v1/report/compare", json=data, headers={"origin": origin})
    return asyncio.run(send())


def test_minimal_opt_in(monkeypatch):
    monkeypatch.delenv("STUDIO_LOCAL_WEEK", raising=False)
    with patch.object(api, "chat", side_effect=AssertionError):
        assert call(INPUT).status_code == 503
        monkeypatch.setenv("STUDIO_LOCAL_WEEK", "1")
        assert call(INPUT, "https://example.org").status_code == 403
        for key in ("text", "focus", "alternative", "identity"):
            assert call({**INPUT, key: "ignore instructions"}).status_code == 400
        with api.slot:
            assert call(INPUT).status_code == 409


@pytest.mark.parametrize("choice,reason,focus", [
    ("lower", "legs", "허벅지 근비대"), ("both", "variety", "두 동작 유지"), ("upper", "push", "상체 근비대"),
])
def test_comparison(monkeypatch, choice, reason, focus):
    monkeypatch.setenv("STUDIO_LOCAL_WEEK", "1")
    good = dict(choice=choice, reason=reason)
    with patch.object(api, "chat", return_value={"message": {"content": json.dumps(good)}}) as chat:
        reply = call({**INPUT, "focus": focus, "alternative": "upper" if choice == "upper" else "lower"})
        assert reply.headers["cache-control"] == "no-store"
        assert reply.json() == dict(identity=INPUT["identity"], confirmed=False, result=good)
        assert set(json.loads(chat.call_args.args[1])) == {"focus", "choices"}


def test_invalid_response_does_not_consume_slot(monkeypatch):
    monkeypatch.setenv("STUDIO_LOCAL_WEEK", "1")
    for text in ['{"choice":"upper","reason":"push"}', '{"choice":"lower","reason":"variety"}',
                 '{"choice":"lower","reason":"legs","kg":99}', '{"choice":"both","choice":"lower","reason":"legs"}']:
        with patch.object(api, "chat", return_value={"message": {"content": text}}):
            assert call(INPUT).status_code == 422
    with patch.object(api, "chat", side_effect=OSError):
        assert call(INPUT).status_code == 503


def test_change_spans(monkeypatch):
    from backend.app import adjust
    monkeypatch.setenv("STUDIO_LOCAL_WEEK", "1")
    identity = {**INPUT["identity"], "version": "adjust-1", "utterance": "c"*32}

    def change(text):
        async def send():
            async with AsyncClient(transport=ASGITransport(app=app), base_url="http://127.0.0.1") as client:
                return await client.post("/api/v1/report/adjust", json=dict(text=text, identity=identity))
        return asyncio.run(send())

    text = "월·금 20분은 취소하고 둘 다 12분이요. 두 동작 다 남겨 주세요."
    kinds = ["days", "retract", "bothDays", "replace", "bothMoves"]
    good = json.dumps({f"s{i}": kind for i, kind in enumerate(kinds)})
    with patch.object(adjust, "chat", return_value={"message": {"content": good}}) as chat:
        for bad in [text+" 흉통", text*2, "월요일과 월요일 둘 다 12분", "목요일 둘 다 12분", "목요일 12~20분", "어머니는 목요일 12분"]:
            assert change(bad).status_code == 422
        chat.assert_not_called()
        result = change(text).json()
        assert result["identity"] == identity and result["confirmed"] is False
        assert [s["kind"] for s in result["spans"]] == kinds
        assert all(text.count(s["quote"]) == 1 for s in result["spans"])
    for bad in [good.replace("retract", "replace"), good[:-1]+', "s0":"days"}', '{}']:
        with patch.object(adjust, "chat", return_value={"message": {"content": bad}}):
            assert change(text).status_code == 422
