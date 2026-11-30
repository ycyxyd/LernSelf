"""Belohnungen: XP, Level, Blumen, Medaillen. Reine Regeln ohne Datenbank, damit sie einfach zu testen sind.

Grundsätze: Belohnungen kommen nur vom Server. Es gibt keine Strafen, nichts wird zurückgenommen.
Falsche Antworten geben trotzdem etwas (Mühe zählt), richtige mehr.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

XP_CORRECT = 10
XP_SELF_CHECK = 5          # offene Aufgaben, die das Kind selbst bewertet
XP_EFFORT = 2              # falsch oder übersprungen
XP_STREAK_BONUS = 5        # ab STREAK_MIN richtigen Antworten in Folge
STREAK_MIN = 3
ROUND_SIZE = 5             # eine Blume je 5 geübte Aufgaben an einem Tag
XP_WORD = 3                # Wort gelernt oder sicher wiederholt


def level_threshold(n: int) -> int:
    """XP, ab denen Level n beginnt: Level 1 ab 0, Level 2 ab 100, Level 3 ab 300, Level 4 ab 600."""
    return 50 * n * (n - 1)


def level_for(xp: int) -> int:
    n = 1
    while level_threshold(n + 1) <= xp:
        n += 1
    return n


def level_progress(xp: int) -> dict[str, int]:
    n = level_for(xp)
    floor, ceil = level_threshold(n), level_threshold(n + 1)
    return {"level": n, "xp": xp, "floor": floor, "ceil": ceil, "into": xp - floor, "span": ceil - floor}


def xp_for_answer(correct: Optional[bool], self_check: bool, correct_in_row: int) -> int:
    """XP für eine Antwort. correct_in_row zählt diese Antwort mit."""
    if correct is None:
        return 0
    if not correct:
        return XP_EFFORT
    base = XP_SELF_CHECK if self_check else XP_CORRECT
    return base + (XP_STREAK_BONUS if correct_in_row >= STREAK_MIN else 0)


def correct_in_row(recent: list[Optional[int]]) -> int:
    """recent: Ergebnisse der letzten Antworten, neueste zuerst (1 richtig, 0 falsch, None offen)."""
    n = 0
    for r in recent:
        if r == 1:
            n += 1
        else:
            break
    return n


def round_completed(count_today: int) -> bool:
    """Wahr genau dann, wenn die heutige Anzahl geübter Aufgaben ein Vielfaches von ROUND_SIZE ist."""
    return count_today > 0 and count_today % ROUND_SIZE == 0


@dataclass(frozen=True)
class Stats:
    mastered_topics: int = 0
    diagnoses_done: int = 0
    units_mastered: int = 0
    grades_mastered: int = 0
    streak_days: int = 0
    words_learned: int = 0

    def get(self, metric: str) -> int:
        return getattr(self, metric)


@dataclass(frozen=True)
class Medal:
    id: str
    tier: str                         # bronze, silver, gold, sticker
    metric: str                       # Hauptkennzahl, wird als Fortschritt gezeigt
    need: int
    alt: Optional[tuple[str, int]] = None   # alternativer Weg zur gleichen Medaille


MEDALS: tuple[Medal, ...] = (
    Medal("bronze_bunny", "bronze", "mastered_topics", 5, ("diagnoses_done", 1)),
    Medal("silver_bird", "silver", "units_mastered", 1, ("streak_days", 7)),
    Medal("gold_angel", "gold", "grades_mastered", 1, ("streak_days", 30)),
    Medal("words_50", "sticker", "words_learned", 50),
    Medal("words_200", "sticker", "words_learned", 200),
    Medal("words_500", "sticker", "words_learned", 500),
)
MEDAL_IDS = tuple(m.id for m in MEDALS)


def medal_earned(m: Medal, s: Stats) -> bool:
    if s.get(m.metric) >= m.need:
        return True
    return bool(m.alt and s.get(m.alt[0]) >= m.alt[1])


def earned_medals(s: Stats) -> list[str]:
    return [m.id for m in MEDALS if medal_earned(m, s)]


def medal_progress(m: Medal, s: Stats) -> dict[str, int]:
    return {"have": min(s.get(m.metric), m.need), "need": m.need}


def stage_for_grade(grade: int) -> int:
    """Altersstufe der Oberfläche: 1 = Klasse 1-3, 2 = Klasse 4-6, 3 = Klasse 7-13."""
    if grade <= 3:
        return 1
    if grade <= 6:
        return 2
    return 3
