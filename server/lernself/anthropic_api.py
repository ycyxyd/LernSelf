"""Claude (Anthropic Messages API) ohne SDK-Abhängigkeit.

Wird vom KI-Tutor (Streaming) und von den KI-Lernpfaden (eine Antwort am Stück) benutzt.
Es werden keine Sampling-Parameter gesendet: neuere Claude-Modelle akzeptieren nur die Standardwerte.

Konfiguration (Umgebungsvariablen)
  ANTHROPIC_API_KEY        Schlüssel aus der Claude Console (console.anthropic.com), getrennt vom Claude-Abo
  ANTHROPIC_BASE_URL       Standard https://api.anthropic.com
  ANTHROPIC_VERSION        Wert für den Header anthropic-version, Standard 2023-06-01
  ANTHROPIC_MODEL          Tutor-Modell, Standard claude-haiku-5-5
  ANTHROPIC_PATHS_MODEL    Modell für Lernpfade, Standard claude-sonnet-5-5
"""
from __future__ import annotations

import json
from typing import Any, AsyncIterator

import httpx

DEFAULT_BASE_URL = "https://api.anthropic.com"
DEFAULT_VERSION = "2023-06-01"


class AnthropicError(RuntimeError):
    def __init__(self, message: str, status: int = 0) -> None:
        super().__init__(message)
        self.status = status


class AnthropicClient:
    def __init__(self, api_key: str, model: str, base_url: str = DEFAULT_BASE_URL,
                 version: str = DEFAULT_VERSION, timeout: float = 60.0,
                 transport: httpx.AsyncBaseTransport | None = None) -> None:
        self.api_key = api_key
        self.model = model
        self.base_url = (base_url or DEFAULT_BASE_URL).rstrip("/")
        self.version = version or DEFAULT_VERSION
        self.timeout = timeout
        self.transport = transport     # nur für Tests

    def _headers(self) -> dict[str, str]:
        return {"x-api-key": self.api_key, "anthropic-version": self.version, "content-type": "application/json"}

    def _body(self, system: str, messages: list[dict[str, str]], max_tokens: int, stream: bool) -> dict[str, Any]:
        body: dict[str, Any] = {"model": self.model, "max_tokens": max_tokens, "messages": _merge_roles(messages)}
        if system:
            body["system"] = system
        if stream:
            body["stream"] = True
        return body

    async def create(self, system: str, messages: list[dict[str, str]], max_tokens: int = 4000) -> str:
        """Eine vollständige Antwort; gibt den zusammengesetzten Text zurück."""
        try:
            async with httpx.AsyncClient(timeout=self.timeout, transport=self.transport) as client:
                r = await client.post(f"{self.base_url}/v1/messages", headers=self._headers(),
                                      json=self._body(system, messages, max_tokens, False))
        except httpx.HTTPError as e:
            raise AnthropicError(f"Claude API unreachable: {e}") from e
        if r.status_code != 200:
            raise AnthropicError(f"Claude API returned {r.status_code}: {_error_text(r.text)}", r.status_code)
        try:
            data = r.json()
        except ValueError as e:
            raise AnthropicError("unexpected Claude API response") from e
        return "".join(b.get("text", "") for b in data.get("content", []) if b.get("type") == "text")

    async def stream(self, system: str, messages: list[dict[str, str]], max_tokens: int = 600) -> AsyncIterator[str]:
        """Server-Sent Events: liefert nur die Text-Deltas."""
        try:
            async with httpx.AsyncClient(timeout=self.timeout, transport=self.transport) as client:
                async with client.stream("POST", f"{self.base_url}/v1/messages", headers=self._headers(),
                                         json=self._body(system, messages, max_tokens, True)) as resp:
                    if resp.status_code != 200:
                        detail = (await resp.aread()).decode(errors="replace")
                        raise AnthropicError(f"Claude API returned {resp.status_code}: {_error_text(detail)}",
                                             resp.status_code)
                    async for line in resp.aiter_lines():
                        if not line.startswith("data:"):
                            continue
                        try:
                            event = json.loads(line[5:].strip())
                        except json.JSONDecodeError:
                            continue
                        kind = event.get("type")
                        if kind == "content_block_delta":
                            delta = event.get("delta") or {}
                            if delta.get("type") == "text_delta" and delta.get("text"):
                                yield delta["text"]
                        elif kind == "error":
                            err = event.get("error") or {}
                            raise AnthropicError(f"Claude API stream error: {err.get('type', '')} "
                                                 f"{err.get('message', '')}".strip())
                        elif kind == "message_stop":
                            break
        except httpx.HTTPError as e:
            raise AnthropicError(f"Claude API unreachable: {e}") from e


def _merge_roles(messages: list[dict[str, str]]) -> list[dict[str, str]]:
    """Die API verlangt, dass die erste Nachricht vom Nutzer kommt und sich die Rollen abwechseln."""
    out: list[dict[str, str]] = []
    for m in messages:
        role = "assistant" if m.get("role") == "assistant" else "user"
        text = str(m.get("content", ""))
        if not text.strip():
            continue
        if not out and role == "assistant":
            continue
        if out and out[-1]["role"] == role:
            out[-1]["content"] += "\n\n" + text
        else:
            out.append({"role": role, "content": text})
    return out


def _error_text(raw: str) -> str:
    try:
        err = json.loads(raw).get("error") or {}
        return f"{err.get('type', '')}: {err.get('message', '')}"[:300]
    except (ValueError, AttributeError):
        return raw[:300]
