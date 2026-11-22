"""KI-Tutor: Backend nach Konfiguration, gemeinsame Sicherheitsprüfung, Ausweichlösung und Protokoll."""
from __future__ import annotations

import logging
from typing import AsyncIterator

from ..config import Settings
from ..i18n import tr
from ..anthropic_api import AnthropicClient
from .anthropic import AnthropicTutor
from .base import TutorBackend, TutorError, TutorRequest
from .deeptutor import DeepTutorTutor
from .offline import OfflineTutor
from .openai_compat import OpenAICompatTutor
from .prompts import MAX_CHARS
from .safety import check_child_message, clean_output

log = logging.getLogger(__name__)

__all__ = ["TutorService", "TutorRequest", "TutorError"]


def build_backend(cfg: Settings) -> TutorBackend:
    kind = cfg.tutor_backend.lower()
    if kind == "anthropic" and not cfg.anthropic_api_key:
        log.warning("TUTOR_BACKEND=anthropic, aber ANTHROPIC_API_KEY ist leer: Tutor ohne KI")
    if kind == "anthropic" and cfg.anthropic_api_key:
        return AnthropicTutor(AnthropicClient(cfg.anthropic_api_key, cfg.anthropic_model, cfg.anthropic_base_url,
                                              cfg.anthropic_version))
    if kind == "openai":
        return OpenAICompatTutor(cfg.llm_base_url, cfg.llm_api_key, cfg.llm_model)
    if kind == "deeptutor":
        return DeepTutorTutor(cfg.deeptutor_url, cfg.deeptutor_token, cfg.deeptutor_username,
                              cfg.deeptutor_password)
    return OfflineTutor()


class TutorService:
    def __init__(self, cfg: Settings, backend: TutorBackend | None = None) -> None:
        self.cfg = cfg
        self.backend = backend or build_backend(cfg)
        self.offline = OfflineTutor()

    async def run(self, req: TutorRequest, ai_enabled: bool = True) -> AsyncIterator[dict]:
        """Ereignisse: {"type": "delta", "text"} / {"type": "blocked", "text", "flag"} / {"type": "done", "backend"}."""
        if req.mode == "chat":
            chk = check_child_message(req.message)
            if not chk.ok:
                yield {"type": "blocked", "text": chk.reply, "flag": chk.flag}
                yield {"type": "done", "backend": "safety"}
                return
        backend = self.backend if ai_enabled else self.offline
        used = backend.name
        total = 0
        try:
            async for piece in backend.stream(req):
                piece = clean_output(piece)
                total += len(piece)
                yield {"type": "delta", "text": piece}
                if total > MAX_CHARS * 3:
                    break
        except TutorError as e:
            log.warning("Tutor-Backend %s fehlgeschlagen: %s, weiter offline", backend.name, e)
            used = "offline-fallback"
            yield {"type": "notice", "text": tr("tutor.fallback_notice", req.lang)}
            async for piece in self.offline.stream(req):
                yield {"type": "delta", "text": piece}
        yield {"type": "done", "backend": used}
