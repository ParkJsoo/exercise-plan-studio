import asyncio

from httpx import ASGITransport, AsyncClient

from backend.app.main import app


def test_studio_api_exposes_health_and_body_input_only():
    async def check():
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://127.0.0.1") as client:
            health = await client.get("/api/v1/health")
            assert health.status_code == 200
            assert health.json() == {"status": "ok"}
            schema = (await client.get("/openapi.json")).json()
            assert set(schema["paths"]) == {"/api/v1/health", "/api/v1/body-input/read"}
            for path in ("cases", "rulesets"):
                assert (await client.get(f"/api/v1/{path}")).status_code == 404
            for path in ("audits", "audits/text", "audits/structured"):
                assert (await client.post(f"/api/v1/{path}", json={})).status_code in (404, 405)

    asyncio.run(check())
