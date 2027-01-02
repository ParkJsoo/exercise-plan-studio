"""Local, opt-in interview assistance. No model-generated decisions."""
import asyncio
from collections.abc import Awaitable, Callable
from threading import BoundedSemaphore

import httpx
from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from .local_http import consultation_payload, consultation_text, reply, while_connected
from .local_model import generate
from . import body_question, plan_question
from . import consultation_next as followup

router = APIRouter(prefix="/api/v1/consultation")
NEXT_TIMEOUT_SECONDS = 2
HISTORY_TIMEOUT_SECONDS = 5
slot = BoundedSemaphore(1)


async def run_inference(timeout: float, operation: Callable[[], Awaitable[JSONResponse]]) -> JSONResponse:
    """Reserve the same slot for all routes, including topic selection.

    Only start the operation after admission. Cancellation must finish before
    another request can use the model. Invalid or private inputs never queue.
    """
    if not slot.acquire(blocking=False):
        return reply(429)
    try:
        async with asyncio.timeout(timeout):
            return await operation()
    except (httpx.HTTPError, OSError, ValueError, KeyError, TypeError, RecursionError):
        return reply(503)
    finally:
        slot.release()


async def explain_topics(request: Request, *, plan: bool = False) -> JSONResponse:
    question = await consultation_text(request)
    if isinstance(question, JSONResponse):
        return question
    if not body_question.permitted(question):
        return reply(422)

    async def classify() -> JSONResponse:
        classifier = plan_question if plan else body_question
        content, model = await while_connected(request, lambda: generate(
            question, classifier.PROMPT, classifier.SCHEMA, verify_completion=True))
        result = {"topics" if plan else "topic": classifier.parse(content)}
        return reply(200, model=model, **result)

    return await run_inference(10, classify)


@router.post("/body-topic", include_in_schema=False)
async def body_topic(request: Request) -> JSONResponse:
    return await explain_topics(request)


@router.post("/plan-topics", include_in_schema=False)
async def plan_topics(request: Request) -> JSONResponse:
    return await explain_topics(request, plan=True)


@router.post("/next", include_in_schema=False)
async def next_question(request: Request) -> JSONResponse:
    turn = await consultation_payload(request, "application/json", followup.read_turn)
    if isinstance(turn, JSONResponse):
        return turn
    if not followup.permitted(turn):
        return reply(422)

    async def propose() -> JSONResponse:
        content, model = await while_connected(request, lambda: generate(*followup.request_format(turn)))
        return reply(200, version=1, model=model, **followup.proposal(turn, content))

    # Cold model startup can exceed the ranking budget. Allow it once for
    # evidence extraction rather than issuing a second request.
    timeout = HISTORY_TIMEOUT_SECONDS if followup.selects_history(turn) else NEXT_TIMEOUT_SECONDS
    return await run_inference(timeout, propose)
