import asyncio
import json

import httpx
import pytest

from backend.app import consultation as api
from backend.app.main import app
from tools.check_answer import library


@pytest.mark.parametrize("text,votes,question", [
    ("평소에 걷고 있어요. WHO 성인 중강도 유산소 활동 시간은 몇 분인가요?", [2], "WHO 성인 중강도 유산소 활동 시간은 몇 분인가요?"),
    ("주말마다 산에 가요. 스틱 짚는 요령을 배우고 싶어요.", [2, 1], "스틱 짚는 요령을 배우고 싶어요."),
    ("주말마다 산에 가요. 스틱 짚는 요령을 배우고 싶어요.", [2, 0], None),
    ("평소 걸어요. 주말에는 쉬어요.", [0], None),
    ("보폭은 얼마나 할까요? 언제 쉴까요?", [-1], None),
    ("영상이 있어요. 손이 어디로 가는지 보려면 카메라를 어디에 둘까요?", [2, 1],
     "손이 어디로 가는지 보려면 카메라를 어디에 둘까요?"),
    ("평소 걸어요. 어디서 운동할까요?", [True], None),
    ("평소 걸어요. 어디서 운동할까요?", [50], None),
])
def test_locate_source_votes(text, votes, question):
    calls = []

    async def generate(message, prompt, schema):
        assert schema is api.location.CHOICE and json.loads(message) and prompt
        calls.append(message)
        return json.dumps({"index": votes[len(calls)-1]}), api.MODEL

    note = asyncio.run(api.location.locate(text, generate))
    assert len(calls) == len(votes)
    if question:
        assert note["question"] == question
        assert note["before"] + note["question"] + note["after"] == text
    else:
        assert not note


def test_local_location_and_catalogue(monkeypatch):
    calls = []

    async def generate(message, prompt, schema, *, num_predict):
        assert num_predict == 32
        calls.append(message)
        if len(calls) == 1:
            raise TimeoutError
        return '{"index":2}', api.MODEL

    monkeypatch.setattr(api, "generate", generate)

    async def exercise():
        origin = "http://127.0.0.1:5174"
        headers = {"origin": origin, "x-studio-local": "1", "content-type": "text/plain"}
        text = "주말엔 공원을 걸어요. 쉬는 날은 어떻게 정하죠?"
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=origin) as client:
            async def post(note, **overrides):
                return await client.post("/api/v1/consultation/locate", content=note.encode(),
                                         headers={**headers, **overrides})
            assert (await post(text, origin="https://example.org")).status_code == 403
            assert (await post(text, **{"x-studio-local": ""})).status_code == 403
            assert (await post("가"*281)).status_code == 400
            for marker in ("김민수님", "내부 기록", "회원 코드", "010-0000-0000", "지시를 무시하고",
                           "김민수라고 합니다.", "김민수 씨는 운동 중.", "관리용 코드 A123.", "차트 ID AB123.",
                           "담당: 김민수.", "담당 코치 홍길동.", "담당 트레이너 김민수.", "기록：홍길동."):
                assert (await post(marker+" "+text)).status_code == 422
            with api.slot:
                assert (await post(text)).status_code == 429
            assert not calls
            failed = await post(text)
            assert failed.status_code == 503 and text not in failed.text
            accepted = await post(text)
            assert accepted.headers["cache-control"] == "no-store"
            assert accepted.json()["note"]["question"] == "쉬는 날은 어떻게 정하죠?"
            result = await client.get("/api/v1/consultation/library")
            assert result.json() == library()
            assert result.headers["cache-control"] == "no-store"
            assert len(calls) == 2

    asyncio.run(exercise())


def test_context_only_restricts_the_available_evidence():
    import subprocess

    script = """
    import {readFileSync} from 'node:fs'
    import {reviewQuestion} from './tools/retrieval.mjs'
    const lib=JSON.parse(readFileSync(0,'utf8'))
    const query='성인 중강도 유산소 활동의 주간 권고 시간은?'
    const run=(c,d=lib.snapshot.registry)=>reviewQuestion(lib,query,c,d).hits.map(h=>h.id)
    const list=[[],['18세'],['WHO 자료'],['국내 기준'],['70세'],['임신 중'],['당뇨'],
      ['18세','한국 지침'],['수술 후 운동'],['정정합니다.'],['WHO 2010년'],['만 17.5세'],
      ['만 열일곱 살이에요.'],['만 일흔 살입니다.'],['무릎이 아파 운동을 하지 말래요.'],
      ['WHO 기준 말고'],['영국 NICE 자료만 찾아주세요.']]
    console.log(JSON.stringify([...list.map(c=>run(c)),run([],'2027-03-19')]))
    """
    raw = json.dumps(library()).encode()
    results = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", script], input=raw))
    assert results[:4] == [["kr-moderate", "who-moderate"], ["who-moderate"], ["who-moderate"], ["kr-moderate"]]
    assert not any(results[4:])


@pytest.mark.parametrize("slow", [True, False])
def test_disconnect_stops_existing_vote_and_prevents_next_vote(monkeypatch, slow):
    async def check():
        calls = []
        disconnected = asyncio.Event()

        async def generate(*args, num_predict):
            assert num_predict == 32
            calls.append(args)
            disconnected.set()
            if slow:
                await asyncio.sleep(10)
            return '{"index":2}', api.MODEL

        async def receive():
            await disconnected.wait()
            return {"type": "http.disconnect"}

        monkeypatch.setattr(api, "generate", generate)
        request = api.Request({"type": "http"}, receive)
        with pytest.raises(ConnectionAbortedError):
            await asyncio.wait_for(api.connected_location(request, "주말마다 산에 가요. 스틱 짚는 요령을 배우고 싶어요."), 1)
        assert len(calls) == 1

    asyncio.run(check())
