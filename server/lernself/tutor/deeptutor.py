"""通过 DeepTutor 的 WebSocket 轮次协议（v2.0）做辅导。

DeepTutor 负责模型选择、记忆、知识库检索；LernSelf 负责把知识点、题目、孩子的作答
和儿童安全规则组织进消息里。每个（孩子, 知识点）复用一个 DeepTutor 会话，让追问有上下文。

鉴权：
    DEEPTUTOR_TOKEN            直接给 JWT（dt_token）
    DEEPTUTOR_USERNAME/PASSWORD  自动登录拿 dt_token
    都不给                      适用于 DeepTutor 关闭了鉴权（AUTH_ENABLED=false）的内网部署

DEEPTUTOR_MCP：这一轮允许 DeepTutor 用哪些 MCP 服务（逗号分隔，比如 lernself）。
DeepTutor 按轮次筛选 MCP 服务，不写时沿用 DeepTutor 账号里的偏好设置。
"""
from __future__ import annotations

import asyncio
import json
import logging
import os
import time
from typing import AsyncIterator, Optional
from urllib.parse import quote

import httpx
import websockets

from .base import TutorError, TutorRequest
from .prompts import deeptutor_message

log = logging.getLogger(__name__)
PROTOCOL = "2.0"


class DeepTutorTutor:
    name = "deeptutor"

    def __init__(self, base_url: str, token: str = "", username: str = "", password: str = "",
                 tools: Optional[list[str]] = None, timeout: float = 120.0) -> None:
        self.base_url = base_url.rstrip("/")
        self.token = token
        self.username = username
        self.password = password
        self.tools = tools if tools is not None else [
            t.strip() for t in os.environ.get("DEEPTUTOR_TOOLS", "").split(",") if t.strip()]
        self.mcp = [m.strip() for m in os.environ.get("DEEPTUTOR_MCP", "").split(",") if m.strip()]
        self.timeout = timeout
        self.sessions: dict[str, str] = {}
        self._login_lock = asyncio.Lock()
        self._token_at = 0.0

    @property
    def ws_url(self) -> str:
        if self.base_url.startswith("https://"):
            return "wss://" + self.base_url[len("https://"):] + "/ws"
        if self.base_url.startswith("http://"):
            return "ws://" + self.base_url[len("http://"):] + "/ws"
        return self.base_url + "/ws"

    async def _ensure_token(self, force: bool = False) -> str:
        if self.token and not force:
            return self.token
        if not (self.username and self.password):
            return self.token
        async with self._login_lock:
            if self.token and not force and time.time() - self._token_at < 3600:
                return self.token
            async with httpx.AsyncClient(timeout=20) as client:
                r = await client.post(f"{self.base_url}/api/auth/login",
                                      json={"username": self.username, "password": self.password})
                if r.status_code != 200:
                    raise TutorError(f"DeepTutor login failed ({r.status_code})")
                tok = r.cookies.get("dt_token") or ""
                if not tok:
                    raise TutorError("DeepTutor login returned no dt_token")
                self.token, self._token_at = tok, time.time()
        return self.token

    async def stream(self, req: TutorRequest) -> AsyncIterator[str]:
        async for piece in self.stream_raw(deeptutor_message(req), req):
            yield piece

    async def stream_raw(self, content: str, req: TutorRequest) -> AsyncIterator[str]:
        """Eine Runde mit beliebigem Text. Ohne req.session_key wird eine neue Sitzung angelegt."""
        token = await self._ensure_token()
        url = self.ws_url + (f"?token={quote(token)}" if token else "")
        command = {
            "type": "start_turn",
            "protocol_version": PROTOCOL,
            "content": content,
            "capability": "chat",
            "language": req.lang or "de",
            "tools": self.tools,
        }
        if self.mcp:
            command["mcp"] = self.mcp
        sid = self.sessions.get(req.session_key) if req.session_key else None
        if sid:
            command["session_id"] = sid
        try:
            async with websockets.connect(url, open_timeout=15, max_size=8 * 1024 * 1024) as ws:
                await ws.send(json.dumps(command, ensure_ascii=False))
                deadline = time.monotonic() + self.timeout
                while True:
                    remaining = deadline - time.monotonic()
                    if remaining <= 0:
                        raise TutorError("DeepTutor timed out")
                    raw = await asyncio.wait_for(ws.recv(), timeout=remaining)
                    ev = json.loads(raw)
                    etype = ev.get("type")
                    if ev.get("session_id") and req.session_key:
                        self.sessions[req.session_key] = ev["session_id"]
                    if etype == "content" and ev.get("content"):
                        yield ev["content"]
                    elif etype in ("error", "protocol_error"):
                        raise TutorError(f"DeepTutor: {ev.get('content') or ev.get('message') or etype}")
                    elif etype == "done":
                        break
        except websockets.InvalidStatus as e:
            code = getattr(getattr(e, "response", None), "status_code", "?")
            raise TutorError(f"DeepTutor refused the connection (HTTP {code})") from e
        except (OSError, websockets.WebSocketException, asyncio.TimeoutError) as e:
            raise TutorError(f"cannot connect to DeepTutor: {e}") from e
