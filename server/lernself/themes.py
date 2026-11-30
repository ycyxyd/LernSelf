"""Oberflächenstile je Altersstufe. Reine Regeln: Stufe folgt der Klasse, der Stil darf das Kind wählen.

Stufe 1 = Klasse 1-3 (Tierbegleiter), Stufe 2 = Klasse 4-6 (Reisen, Frau Sommer), Stufe 3 = Klasse 7-13 (erwachsen).
Die Namen der Stile stehen im Web-Client (i18n); hier nur die Kennungen.
"""
from __future__ import annotations

from typing import Optional

from .rewards import stage_for_grade

STYLES: dict[int, tuple[str, ...]] = {
    1: ("insel", "meer", "weltall"),
    2: ("inseln", "sterne", "eis"),
    3: ("neon", "hell", "synth", "tusche"),
}
BUDDY: dict[int, str] = {1: "animal", 2: "teacher", 3: "orb"}
ALL_STYLES = frozenset(s for v in STYLES.values() for s in v)


def default_style(grade: int) -> str:
    return STYLES[stage_for_grade(grade)][0]


def is_valid(grade: int, style: Optional[str]) -> bool:
    return bool(style) and style in STYLES[stage_for_grade(grade)]


def resolve_style(grade: int, chosen: Optional[str]) -> str:
    """Gewählter Stil, wenn er zur Stufe passt, sonst der Standard der Stufe (z. B. nach dem Wechsel von Klasse 3 auf 4)."""
    return chosen if is_valid(grade, chosen) else default_style(grade)


def theme_info(grade: int, chosen: Optional[str]) -> dict[str, object]:
    stage = stage_for_grade(grade)
    return {"stage": stage, "style": resolve_style(grade, chosen), "styles": list(STYLES[stage]), "buddy": BUDDY[stage]}
