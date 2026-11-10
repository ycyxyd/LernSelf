"""Gemeinsame Schnittstelle der KI-Tutor-Backends."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, AsyncIterator, Optional, Protocol


class TutorError(RuntimeError):
    pass


@dataclass
class TutorRequest:
    mode: str                         # explain | hint | chat
    child_id: str
    grade_label: str
    topic: dict[str, Any]             # Name, Kernaussage, Lernziele, Voraussetzungen
    message: str = ""
    question: Optional[dict[str, Any]] = None   # prompt / choices / answerText / explanation
    child_answer: str = ""
    tries: int = 0
    history: list[dict[str, str]] = field(default_factory=list)
    session_key: str = ""             # damit DeepTutor eine Sitzung pro Kind und Thema wiederverwendet
    lang: str = "de"                  # Antwortsprache: de | en | zh
    school: str = ""                  # z. B. "Gymnasium, Nordrhein-Westfalen" (optional)


class TutorBackend(Protocol):
    name: str

    def stream(self, req: TutorRequest) -> AsyncIterator[str]:
        ...
