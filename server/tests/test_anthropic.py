"""Claude-Backend gegen einen nachgebauten Messages-Endpunkt."""
import asyncio
import json

import httpx

from lernself.anthropic_api import AnthropicClient, AnthropicError, _merge_roles
from lernself.generate import AnthropicCompleter, GenerationError
from lernself.tutor.anthropic import AnthropicTutor
from lernself.tutor.base import TutorError, TutorRequest


def _sse(*events):
    return "".join(f"event: {e['type']}\ndata: {json.dumps(e)}\n\n" for e in events)


def test_create_sends_headers_and_no_sampling_params():
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["headers"] = request.headers
        seen["body"] = json.loads(request.content)
        seen["url"] = str(request.url)
        return httpx.Response(200, json={"content": [{"type": "text", "text": '{"ok": '},
                                                     {"type": "text", "text": "true}"}]})

    c = AnthropicClient("sk-test", "claude-sonnet-5-5", transport=httpx.MockTransport(handler))
    out = asyncio.run(c.create("sys", [{"role": "user", "content": "hi"}], max_tokens=100))
    assert out == '{"ok": true}'
    assert seen["url"] == "https://api.anthropic.com/v1/messages"
    assert seen["headers"]["x-api-key"] == "sk-test"
    assert seen["headers"]["anthropic-version"] == "2023-06-01"
    body = seen["body"]
    assert body["model"] == "claude-sonnet-5-5" and body["system"] == "sys" and body["max_tokens"] == 100
    assert "temperature" not in body and "top_p" not in body


def test_stream_yields_text_deltas_only():
    events = _sse({"type": "message_start", "message": {}},
                  {"type": "content_block_start", "index": 0, "content_block": {"type": "text", "text": ""}},
                  {"type": "content_block_delta", "index": 0, "delta": {"type": "text_delta", "text": "Hallo"}},
                  {"type": "ping"},
                  {"type": "content_block_delta", "index": 0, "delta": {"type": "text_delta", "text": " Lea"}},
                  {"type": "message_stop"})
    transport = httpx.MockTransport(lambda r: httpx.Response(200, text=events,
                                                             headers={"content-type": "text/event-stream"}))
    tutor = AnthropicTutor(AnthropicClient("k", "claude-haiku-5-5", transport=transport))
    req = TutorRequest(mode="chat", child_id="c", grade_label="Klasse 3", topic={"name": "Einmaleins"},
                       message="Was ist 3 mal 4?", history=[{"role": "tutor", "content": "Hi"}], lang="de")

    async def collect():
        return [p async for p in tutor.stream(req)]

    assert "".join(asyncio.run(collect())) == "Hallo Lea"


def test_errors_become_tutor_and_generation_errors():
    transport = httpx.MockTransport(lambda r: httpx.Response(
        401, json={"type": "error", "error": {"type": "authentication_error", "message": "invalid x-api-key"}}))
    client = AnthropicClient("bad", "m", transport=transport)
    tutor = AnthropicTutor(client)
    req = TutorRequest(mode="chat", child_id="c", grade_label="", topic={}, message="x")

    async def run_tutor():
        return [p async for p in tutor.stream(req)]

    try:
        asyncio.run(run_tutor())
        raise AssertionError("expected TutorError")
    except TutorError as e:
        assert "401" in str(e) and "authentication_error" in str(e)
    try:
        asyncio.run(AnthropicCompleter(client).complete("s", "u", "de"))
        raise AssertionError("expected GenerationError")
    except GenerationError as e:
        assert e.code == "paths.failed"


def test_roles_are_merged_and_start_with_user():
    msgs = _merge_roles([{"role": "assistant", "content": "a"}, {"role": "user", "content": "b"},
                         {"role": "user", "content": "c"}, {"role": "assistant", "content": " "},
                         {"role": "assistant", "content": "d"}])
    assert msgs == [{"role": "user", "content": "b\n\nc"}, {"role": "assistant", "content": "d"}]


def test_build_backends_from_settings(tmp_path, monkeypatch):
    from lernself.config import Settings
    from lernself.generate import build_completer
    from lernself.tutor import build_backend

    monkeypatch.setenv("TUTOR_BACKEND", "anthropic")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-x")
    monkeypatch.setenv("LERNSELF_DATA_DIR", str(tmp_path))
    cfg = Settings()
    assert build_backend(cfg).name == "anthropic"
    comp = build_completer(cfg)
    assert comp.name == "anthropic" and comp.client.model == "claude-sonnet-5-5"
    monkeypatch.setenv("ANTHROPIC_API_KEY", "")
    assert build_backend(Settings()).name == "offline"
