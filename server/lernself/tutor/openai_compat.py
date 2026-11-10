"""任何兼容 OpenAI Chat Completions 的模型服务（DeepSeek、通义千问、Kimi、OpenAI、本地 Ollama 等）。"""
from __future__ import annotations

import json
from typing import AsyncIterator

import httpx

from .base import TutorError, TutorRequest
from .prompts import system_prompt, user_message


class OpenAICompatTutor:
    name = "openai"

    def __init__(self, base_url: str, api_key: str, model: str, timeout: float = 60.0) -> None:
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.model = model
        self.timeout = timeout

    async def stream(self, req: TutorRequest) -> AsyncIterator[str]:
        messages = [{"role": "system", "content": system_prompt(req)}]
        for h in req.history[-6:]:
            role = "assistant" if h.get("role") == "tutor" else "user"
            messages.append({"role": role, "content": str(h.get("content", ""))[:600]})
        messages.append({"role": "user", "content": user_message(req)})
        headers = {"Content-Type": "application/json"}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
        body = {"model": self.model, "messages": messages, "stream": True, "temperature": 0.4, "max_tokens": 600}
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                async with client.stream("POST", f"{self.base_url}/chat/completions", headers=headers,
                                         json=body) as resp:
                    if resp.status_code != 200:
                        detail = (await resp.aread()).decode(errors="replace")[:300]
                        raise TutorError(f"model service returned {resp.status_code}: {detail}")
                    async for line in resp.aiter_lines():
                        if not line.startswith("data:"):
                            continue
                        data = line[5:].strip()
                        if data == "[DONE]":
                            break
                        try:
                            chunk = json.loads(data)
                        except json.JSONDecodeError:
                            continue
                        for choice in chunk.get("choices", []):
                            delta = (choice.get("delta") or {}).get("content")
                            if delta:
                                yield delta
        except httpx.HTTPError as e:
            raise TutorError(f"cannot connect to model service: {e}") from e
