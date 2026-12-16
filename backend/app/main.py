"""Local HTTP entry point for Exercise Plan Studio."""

from os import environ
from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from .body_input import router as body_input_router
from .consultation import router as consultation_router

app = FastAPI(title="Exercise Plan Studio")
app.include_router(body_input_router)
app.include_router(consultation_router)


@app.get("/api/v1/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


if environ.get("AUDITOR_SERVE_WEB") == "1":
    dist = Path(__file__).resolve().parents[2] / "frontend/dist"
    app.mount("/", StaticFiles(directory=dist, html=True), name="web")
