import asyncio

from httpx import ASGITransport, AsyncClient

from backend.app.main import app


def test_studio_api_exposes_current_local_routes():
    async def check():
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://127.0.0.1") as client:
            health = await client.get("/api/v1/health")
            assert health.status_code == 200
            assert health.json() == {"status": "ok"}
            schema = (await client.get("/openapi.json")).json()
            assert set(schema["paths"]) == {
                "/api/v1/health", "/api/v1/body-input/read",
                "/api/v1/consultation/excerpts", "/api/v1/consultation/wording",
                "/api/v1/consultation/locate", "/api/v1/consultation/library",
            }
            for path in ("cases", "rulesets"):
                assert (await client.get(f"/api/v1/{path}")).status_code == 404
            for path in ("audits", "audits/text", "audits/structured"):
                assert (await client.post(f"/api/v1/{path}", json={})).status_code in (404, 405)

    asyncio.run(check())
