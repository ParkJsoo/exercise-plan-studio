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
                "/api/v1/health", "/api/v1/body-input/read", "/api/v1/report/intent", "/api/v1/report/evidence", "/api/v1/report/compare", "/api/v1/report/adjust",
            }
            assert (await client.get("/api/v1/consultation/library")).status_code == 404
            for task in ("body-topic", "plan-topics", "next", "excerpts", "wording", "locate", "agent", "comparison-topics", "retry-topics", "priority-topics"):
                assert (await client.post(f"/api/v1/consultation/{task}")).status_code in (404, 405)
            for path in ("cases", "rulesets"):
                assert (await client.get(f"/api/v1/{path}")).status_code == 404
            for path in ("audits", "audits/text", "audits/structured"):
                assert (await client.post(f"/api/v1/{path}", json={})).status_code in (404, 405)

    asyncio.run(check())
