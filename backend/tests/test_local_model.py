import asyncio
import json

import httpx
import pytest

from backend.app import body_question, local_model

NOTE = "체지방률이 뭐예요?"
DATA = {"topic": "ratio"}


def test_local_writer_selection_checks_tags_and_pin(monkeypatch):
    monkeypatch.delenv('STUDIO_WRITING_MODEL', raising=False)
    choose = local_model.select_model

    entries = [{'name': name, 'details': {'format': 'gguf'}} for name in reversed(local_model.WRITERS)]
    assert choose({'models': entries}) == local_model.WRITERS[0]
    assert choose({'models': [{'name': local_model.MODEL, 'details': {'format': 'gguf'}}]}) == local_model.MODEL
    for tags in [None, {}, {'models': None}, {'models': [{'name': 'not-installed'}]},
                 {'models': [{'name': local_model.MODEL, 'details': {'format': 'gguf'}, 'remote_host': 'https://example.org'}]},
                 {'models': [{'name': local_model.MODEL, 'details': {'format': 'gguf'}, 'remote_model': 'external'}]}]:
        with pytest.raises(ValueError):
            choose(tags)
    monkeypatch.setenv('STUDIO_WRITING_MODEL', 'qwen3:8b-q4_K_M')
    assert choose({'models': entries}) == 'qwen3:8b-q4_K_M'
    with pytest.raises(ValueError):
        choose({'models': [{'name': local_model.MODEL}]})
    monkeypatch.setenv('STUDIO_WRITING_MODEL', 'bad:cloud')
    with pytest.raises(ValueError):
        choose({'models': entries + [{'name': 'bad:cloud'}]})


def test_only_send_to_selected_local_model(monkeypatch):
    monkeypatch.setenv('STUDIO_OLLAMA_PORT', '11448')
    monkeypatch.setenv('STUDIO_WRITING_PORT', '11459')
    monkeypatch.setenv('STUDIO_WRITING_MODEL', 'qwen3:8b-q4_K_M')
    calls = []
    real_client = httpx.AsyncClient

    def local(request):
        calls.append(str(request.url))
        if request.method == 'GET':
            assert not request.content
            return httpx.Response(200, json={'models': [
                {'name': 'qwen3:8b-q4_K_M', 'details': {'format': 'safetensors'}},
                {'name': local_model.MODEL, 'details': {'format': 'gguf'}}]})
        body = json.loads(request.content)
        if body['model'] == local_model.MODEL:
            assert 'think' not in body
        else:
            assert body['model'] == 'qwen3:8b-q4_K_M' and body['think'] is False
        assert body['messages'][-1] == {'role': 'user', 'content': NOTE}
        return httpx.Response(200, json={'model': body['model'], 'done': True,
                                        'done_reason': 'stop', 'message': {'content': json.dumps(DATA)}})

    def mock_client(**kwargs):
        assert not kwargs['trust_env']
        return real_client(transport=httpx.MockTransport(local), **kwargs)

    monkeypatch.setattr(httpx, 'AsyncClient', mock_client)

    async def classify():
        return await local_model.generate(NOTE, body_question.PROMPT, body_question.SCHEMA, verify_completion=True)

    assert asyncio.run(classify()) == (json.dumps(DATA), 'qwen3:8b-q4_K_M')
    monkeypatch.delenv('STUDIO_WRITING_PORT')
    monkeypatch.setenv('STUDIO_WRITING_MODEL', local_model.MODEL)
    assert asyncio.run(classify()) == (json.dumps(DATA), local_model.MODEL)
    assert calls == ['http://127.0.0.1:11459/api/tags', 'http://127.0.0.1:11459/api/chat',
                     'http://127.0.0.1:11448/api/tags', 'http://127.0.0.1:11448/api/chat']
    monkeypatch.setenv('STUDIO_WRITING_MODEL', 'invalid')
    with pytest.raises(ValueError):
        asyncio.run(classify())
    assert len(calls) == 5 and calls[-1].endswith('/api/tags')


@pytest.mark.parametrize('change', [
    {'done': False}, {'model': 'other'}, {'done_reason': 'length'}, {'done_reason': 'error'}, {'error': 'failed'},
])
def test_incomplete_or_unexpected_model_response_is_rejected(monkeypatch, change):
    monkeypatch.setenv('STUDIO_WRITING_MODEL', local_model.MODEL)
    real_client = httpx.AsyncClient

    def local(request):
        if request.method == 'GET':
            return httpx.Response(200, json={'models': [{'name': local_model.MODEL, 'details': {'format': 'gguf'}}]})
        return httpx.Response(200, json={'done': True, 'done_reason': 'stop', 'model': local_model.MODEL,
                                         'message': {'content': json.dumps(DATA)}, **change})

    monkeypatch.setattr(httpx, 'AsyncClient', lambda **kw: real_client(transport=httpx.MockTransport(local), **kw))
    with pytest.raises(ValueError):
        asyncio.run(local_model.generate(NOTE, body_question.PROMPT, body_question.SCHEMA, verify_completion=True))
