"""Ephemeral local result-sheet reading. Candidates never become confirmed facts here."""
from __future__ import annotations

import asyncio
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
from threading import BoundedSemaphore

from fastapi import APIRouter, Request
from starlette.requests import ClientDisconnect
from fastapi.responses import JSONResponse

from .body_sheet import candidate_values
from .body_contract import Identity, Reply
from .local_http import local

router = APIRouter()
LIMIT = 10 * 1024 * 1024
reader_slot = BoundedSemaphore(1)


def read_document(data: bytes, content_type: str) -> dict:
    if sys.platform != "darwin" or not shutil.which("swift"):
        raise RuntimeError("unavailable")
    cache = Path(__file__).resolve().parents[2] / ".cache" / "swift-modules"
    cache.mkdir(parents=True, exist_ok=True)
    result = subprocess.run(
        ["swift", "-module-cache-path", str(cache), str(Path(__file__).with_name("body_reader.swift")), content_type],
        input=data, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=60, check=True,
    )
    parsed = json.loads(result.stdout)
    return candidate_values(parsed["lines"], parsed.get("focused"))


def failure(detail: str, status: int = 422) -> JSONResponse:
    return JSONResponse({"detail": detail, "confirmed": False}, status_code=status,
                        headers={"Cache-Control": "no-store"})


@router.post("/api/v1/body-input/read", response_model=Reply, openapi_extra={
    "parameters": [{"name": key, "in": "header", "required": True, "schema": {"type": "string"}}
                   for key in ("X-Sheet", "X-Revision", "X-Request")],
    "requestBody": {"required": True, "content": {
        kind: {"schema": {"type": "string", "format": "binary"}}
        for kind in ("image/png", "image/jpeg", "application/pdf")}},
})
async def read_body_input(request: Request):
    try:
        if not request.client or not local(request.client.host) or not local(request.url.hostname):
            return failure("이 기기에서만 읽을 수 있습니다.", 403)
        origin = request.headers.get("origin")
        if origin and origin != f"{request.url.scheme}://{request.url.netloc}":
            return failure("허용되지 않은 요청 출처입니다.", 403)
    except ValueError:
        return failure("요청 주소를 확인하세요.", 403)
    try:
        revision = request.headers["x-revision"]
        if not re.fullmatch(r"0|[1-9][0-9]{0,9}", revision):
            raise ValueError("revision")
        identity = Identity(sheet=request.headers["x-sheet"], revision=int(revision),
                            request=request.headers["x-request"])
    except (KeyError, ValueError):
        return failure("요청 정보를 확인하세요.", 400)
    kind = request.headers.get("content-type", "").split(";")[0]
    if kind not in {"image/png", "image/jpeg", "application/pdf"}:
        return failure("PNG·JPEG 사진/스크린샷 또는 단일 페이지 PDF만 읽을 수 있습니다.", 415)
    data = bytearray()
    try:
        async for chunk in request.stream():
            if len(data) + len(chunk) > LIMIT:
                return failure("파일은 10 MB 이하로 선택하세요. 수기 입력으로도 진행할 수 있습니다.", 413)
            data.extend(chunk)
    except ClientDisconnect:
        return failure("전송이 중단됐습니다.", 400)
    valid_magic = (kind == "image/png" and data.startswith(b"\x89PNG\r\n\x1a\n") or
                   kind == "image/jpeg" and data.startswith(b"\xff\xd8\xff") or
                   kind == "application/pdf" and data.startswith(b"%PDF-"))
    if not valid_magic:
        return failure("파일 내용과 형식이 맞지 않습니다. 원본을 다시 선택하거나 직접 입력하세요.")
    if not reader_slot.acquire(blocking=False):
        return failure("다른 결과지를 읽는 중입니다. 잠시 뒤 다시 읽거나 직접 입력하세요.", 409)
    try:
        payload = bytes(data)
        data.clear()
        def read_and_release():
            try:
                return read_document(payload, kind)
            finally:
                reader_slot.release()
        future = asyncio.get_running_loop().run_in_executor(None, read_and_release)
        # The worker owns the semaphore until it actually ends, even if the client leaves.
        result = await asyncio.shield(future)
        reply = Reply(identity=identity, result=result)
        return JSONResponse(reply.model_dump(), headers={"Cache-Control": "no-store"})
    except (RuntimeError, subprocess.SubprocessError, OSError, ValueError, KeyError, TypeError):
        return failure("읽기를 완료하지 못했습니다. 이 기기의 macOS Swift/Vision 환경, 파일 선명도와 단일 페이지 여부를 확인하세요. 원본을 보며 직접 입력할 수 있습니다.")
