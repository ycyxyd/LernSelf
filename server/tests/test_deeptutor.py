"""用一个假的 DeepTutor（v2.0 轮次协议）测试辅导适配器。"""
import asyncio
import json

import pytest
import websockets

from lernself.config import Settings
from lernself.tutor import TutorRequest, TutorService
from lernself.tutor.base import TutorError
from lernself.tutor.deeptutor import DeepTutorTutor

# DeepTutor 的 StartTurnCommand / TurnRequest 用 extra="forbid"：多一个字段就会被拒绝
ALLOWED = {"type", "protocol_version", "content", "client_submission_id", "capability", "session_id", "tools",
           "knowledge_bases", "language", "reply_language_override", "config", "mcp", "skills", "persona"}


def req(key="c1:t1", mode="explain", lang="zh"):
    names = {"zh": ("三年级", "分数的初步认识"), "de": ("Klasse 5", "Brüche verstehen"), "en": ("Grade 5", "Understanding fractions")}
    grade, name = names[lang]
    return TutorRequest(mode=mode, child_id="c1", grade_label=grade,
                        topic={"name": name, "summary": "..."}, session_key=key, lang=lang)


async def fake_deeptutor(received, fail=False):
    async def handler(ws):
        cmd = json.loads(await ws.recv())
        received.append(cmd)
        unknown = set(cmd) - ALLOWED
        if cmd.get("protocol_version") != "2.0" or unknown or cmd.get("type") != "start_turn":
            await ws.send(json.dumps({"type": "protocol_error", "message": f"bad command {unknown}"}))
            return
        sid = cmd.get("session_id") or "sess-1"
        await ws.send(json.dumps({"type": "session", "session_id": sid}))
        if fail:
            await ws.send(json.dumps({"type": "error", "content": "provider down", "session_id": sid}))
            return
        await ws.send(json.dumps({"type": "thinking", "content": "（内部思考，不该发给孩子）", "session_id": sid}))
        for piece in ["把一个", "整体平均分。"]:
            await ws.send(json.dumps({"type": "content", "content": piece, "session_id": sid}))
        await ws.send(json.dumps({"type": "done", "session_id": sid}))

    return await websockets.serve(handler, "127.0.0.1", 0)


def test_stream_and_session_reuse(monkeypatch):
    monkeypatch.setenv("DEEPTUTOR_MCP", "lernself")

    async def main():
        received = []
        server = await fake_deeptutor(received)
        port = server.sockets[0].getsockname()[1]
        dt = DeepTutorTutor(f"http://127.0.0.1:{port}")
        first = "".join([p async for p in dt.stream(req())])
        second = "".join([p async for p in dt.stream(req())])
        server.close()
        await server.wait_closed()
        return received, first, second

    received, first, second = asyncio.run(main())
    assert first == second == "把一个整体平均分。"          # thinking 事件不转发
    assert "session_id" not in received[0]
    assert received[1]["session_id"] == "sess-1"             # 同一个（孩子, 知识点）复用会话
    assert received[0]["mcp"] == ["lernself"]
    assert "AI 助教" in received[0]["content"] and "分数的初步认识" in received[0]["content"]
    assert received[0]["language"] == "zh"


@pytest.mark.parametrize("lang,marker,name", [("de", "KI-Tutor", "Brüche verstehen"),
                                              ("en", "AI tutor", "Understanding fractions")])
def test_prompt_language(lang, marker, name):
    async def main():
        received = []
        server = await fake_deeptutor(received)
        port = server.sockets[0].getsockname()[1]
        dt = DeepTutorTutor(f"http://127.0.0.1:{port}")
        "".join([p async for p in dt.stream(req(lang=lang))])
        server.close()
        await server.wait_closed()
        return received

    received = asyncio.run(main())
    assert received[0]["language"] == lang
    assert marker in received[0]["content"] and name in received[0]["content"]


def test_error_falls_back_to_offline(tmp_path):
    async def main():
        received = []
        server = await fake_deeptutor(received, fail=True)
        port = server.sockets[0].getsockname()[1]
        cfg = Settings(data_dir=tmp_path, secret="x")
        svc = TutorService(cfg, backend=DeepTutorTutor(f"http://127.0.0.1:{port}"))
        events = [e async for e in svc.run(req())]
        server.close()
        await server.wait_closed()
        return events

    events = asyncio.run(main())
    assert events[-1] == {"type": "done", "backend": "offline-fallback"}
    assert any(e["type"] == "notice" for e in events)
    assert "分数的初步认识" in "".join(e.get("text", "") for e in events)
    assert any("AI 助教暂时连不上" in e.get("text", "") for e in events if e["type"] == "notice")


def test_unreachable_raises_tutor_error():
    async def main():
        dt = DeepTutorTutor("http://127.0.0.1:9", timeout=3)
        return [p async for p in dt.stream(req())]

    with pytest.raises(TutorError):
        asyncio.run(main())
