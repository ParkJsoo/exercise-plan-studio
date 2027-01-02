"""Local HTTP entry point for Exercise Plan Studio."""

from os import environ
from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from .body_input import router as body_input_router
from .evidence_api import router as evidence_router
from .intent_api import router as intent_router
from .week_api import router as week_router

app = FastAPI(title="Exercise Plan Studio")
app.include_router(body_input_router)
app.include_router(intent_router)
app.include_router(evidence_router)
app.include_router(week_router)


@app.get("/api/v1/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


if environ.get("AUDITOR_SERVE_WEB") == "1":
    dist = Path(__file__).resolve().parents[2] / "frontend/dist"
    app.mount("/", StaticFiles(directory=dist, html=True), name="web")
