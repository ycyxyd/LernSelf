"""KI-Tutor über Claude (Anthropic Messages API)."""
from __future__ import annotations

from typing import AsyncIterator

from ..anthropic_api import AnthropicClient, AnthropicError
from .base import TutorError, TutorRequest
from .prompts import system_prompt, user_message


class AnthropicTutor:
    name = "anthropic"

    def __init__(self, client: AnthropicClient) -> None:
        self.client = client

    async def stream(self, req: TutorRequest) -> AsyncIterator[str]:
        messages = []
        for h in req.history[-6:]:
            role = "assistant" if h.get("role") == "tutor" else "user"
            messages.append({"role": role, "content": str(h.get("content", ""))[:600]})
        messages.append({"role": "user", "content": user_message(req)})
        try:
            async for piece in self.client.stream(system_prompt(req), messages, max_tokens=600):
                yield piece
        except AnthropicError as e:
            raise TutorError(str(e)) from e
