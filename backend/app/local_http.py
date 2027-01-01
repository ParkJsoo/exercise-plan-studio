"""Loopback checks and HTTP lifecycle for local operations."""
import asyncio
from collections.abc import Callable, Coroutine
from ipaddress import ip_address

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.requests import ClientDisconnect


def local(host: str | None) -> bool:
    if host == "localhost":
        return True
    try:
        return ip_address(host).is_loopback
    except ValueError:
        return False


def reply(code: int, **body: object) -> JSONResponse:
    return JSONResponse(body, status_code=code, headers={"Cache-Control": "no-store"})


async def _consultation_body(request: Request, media_type: str) -> bytes | JSONResponse:
    if (not request.client or not local(request.client.host) or not local(request.url.hostname)
            or request.headers.getlist("origin") != [f"{request.url.scheme}://{request.url.netloc}"]
            or request.headers.getlist("x-studio-local") != ["1"]):
        return reply(403)
    if request.headers.get("content-type", "").split(";")[0] != media_type:
        return reply(415)
    raw = bytearray()
    try:
        async for chunk in request.stream():
            if len(raw) + len(chunk) > 8000:
                return reply(413)
            raw.extend(chunk)
    except ClientDisconnect:
        return reply(400)
    return bytes(raw)


async def consultation_payload[T](
    request: Request, media_type: str, parse: Callable[[bytes], T],
) -> T | JSONResponse:
    """Decode only admitted requests. Domain-specific refusals stay with the caller."""
    raw = await _consultation_body(request, media_type)
    if isinstance(raw, JSONResponse):
        return raw
    try:
        return parse(raw)
    except (ValueError, RecursionError):
        return reply(400)


async def consultation_text(request: Request) -> str | JSONResponse:
    return await consultation_payload(request, "text/plain", lambda raw: raw.decode().strip())


async def while_connected[T](request: Request, start: Callable[[], Coroutine[object, object, T]]) -> T:
    # Only monitor the disconnect after the request body has been consumed.
    if await request.is_disconnected():
        raise ConnectionAbortedError
    job = asyncio.create_task(start())
    try:
        while not job.done():
            await asyncio.wait({job}, timeout=0.1)
            if await request.is_disconnected():
                raise ConnectionAbortedError
        return job.result()
    finally:
        job.cancel()
        await asyncio.gather(job, return_exceptions=True)
