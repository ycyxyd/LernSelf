"""AI 辅导的公共接口。"""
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
    topic: dict[str, Any]             # 名称、要点、目标、先修名称
    message: str = ""
    question: Optional[dict[str, Any]] = None   # prompt / choices / answerText / explanation
    child_answer: str = ""
    tries: int = 0
    history: list[dict[str, str]] = field(default_factory=list)
    session_key: str = ""             # 用于在 DeepTutor 里复用会话


class TutorBackend(Protocol):
    name: str

    def stream(self, req: TutorRequest) -> AsyncIterator[str]:
        ...
