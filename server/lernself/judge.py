"""判题。

题型：
    choice   选择题，answer 是选项字母
    numeric  数值题，答案可以是整数、小数、分数、百分数，或用逗号隔开的多个数
    short    简答题，和 answer / accept 列表做规范化比较
    self     开放题，孩子看答案后自己判断（返回 None）
"""
from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass
from fractions import Fraction
from typing import Optional

from .content import Question

_SEP = re.compile(r"[,，、;；]+")
_NUM = re.compile(r"^([+-]?)(\d+(?:\.\d+)?)(?:/(\d+(?:\.\d+)?))?(%?)$")
# 允许孩子在数值后面带单位（20 m/s、2.7 g/cm³、30°），单位必须以字母或度数符号开头，避免把分数的 /2 当成单位
_TRAIL_UNIT = re.compile(r"(?<=[\d.])\s*[a-zA-Zμ°℃Ω][a-zA-Z0-9μ°℃Ω·/²³⁻]*$")
_SUPER = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹⁻", "0123456789-")


@dataclass
class Verdict:
    correct: Optional[bool]
    reason: str = ""


def normalize_text(s: str) -> str:
    s = unicodedata.normalize("NFKC", s or "")
    s = s.replace("−", "-").replace("–", "-").replace("×", "*").replace("÷", "/")
    s = re.sub(r"\s+", "", s)
    s = s.rstrip("。.!！")
    return s.lower().replace("ß", "ss")


def parse_number(token: str, percent_ok: bool = True) -> Optional[Fraction]:
    t = unicodedata.normalize("NFKC", token).strip().translate(_SUPER)
    t = t.replace("−", "-").replace(" ", "")
    t = _TRAIL_UNIT.sub("", t)
    m = _NUM.match(t)
    if not m:
        return None
    sign, a, b, pct = m.groups()
    try:
        val = Fraction(a)
        if b is not None:
            den = Fraction(b)
            if den == 0:
                return None
            val = val / den
    except (ValueError, ZeroDivisionError):
        return None
    if sign == "-":
        val = -val
    if pct:
        if not percent_ok:
            return None
        val = val / 100
    return val


def _numbers(text: str, percent_ok: bool = True) -> Optional[list[Fraction]]:
    """Referenzlösung im Datenformat: Dezimalpunkt, mehrere Zahlen mit Komma getrennt."""
    parts = [p for p in _SEP.split(unicodedata.normalize("NFKC", text or "")) if p.strip()]
    if not parts:
        return None
    vals = []
    for p in parts:
        v = parse_number(p, percent_ok)
        if v is None:
            return None
        vals.append(v)
    return vals


_STRONG_SEP = re.compile(r"[;；、]+|…+|\.{3,}|\s+(?:und|and|和|rest|r|余)\s+|余", re.I)
_THOUSANDS_COMMA = re.compile(r"^\s*[+-]?[1-9]\d{0,2}(?:,\d{3})+\s*$")
_DEC_COMMA = re.compile(r"^\s*[+-]?\d+,\d+\s*(?:%|[a-zA-Zμ°℃Ω].*)?$")
_THOUSANDS_DOT = re.compile(r"^\s*[+-]?[1-9]\d{0,2}(?:\.\d{3})+\s*$")


def _child_numbers(text: str, expected: int, percent_ok: bool = True,
                   dot_thousands: bool = True) -> Optional[list[Fraction]]:
    """Antwort des Kindes. Versteht das deutsche Dezimalkomma (2,5) und Tausenderpunkte (1.000).

    Mehrere Zahlen trennt man mit Semikolon; ein Komma trennt nur, wenn mehrere Zahlen erwartet werden
    und es kein Dezimalkomma sein kann.
    """
    from .i18n import lang  # spät importieren, judge wird auch ohne Anfrage benutzt

    t = unicodedata.normalize("NFKC", text or "").strip()
    parts = [p for p in _STRONG_SEP.split(t) if p and p.strip()]
    if len(parts) == 1 and expected > 1 and "," in parts[0]:
        parts = [p for p in re.split(r"[,，]+", parts[0]) if p.strip()]
    vals = []
    for p in parts:
        p = p.strip()
        if lang() != "de" and _THOUSANDS_COMMA.match(p):
            p = p.replace(",", "")
        elif _DEC_COMMA.match(p):
            p = p.replace(",", ".", 1)
        elif dot_thousands and lang() == "de" and _THOUSANDS_DOT.match(p):
            p = p.replace(".", "")
        if "," in p or "，" in p:
            sub = [x for x in re.split(r"[,，]+", p) if x.strip()]
        else:
            sub = [p]
        for s in sub:
            v = parse_number(s, percent_ok)
            if v is None:
                return None
            vals.append(v)
    return vals or None


def _close(a: Fraction, b: Fraction) -> bool:
    if a == b:
        return True
    tol = max(abs(b) * Fraction(1, 1000), Fraction(1, 10**6))
    return abs(a - b) <= tol


def _judge_numeric(q: Question, text: str) -> Verdict:
    if q.percent:
        # Lösung ist der Zahlenwert eines Prozentsatzes: 50 und 50 % zählen, 0,5 nicht
        ref = parse_number(q.answer)
        raw = unicodedata.normalize("NFKC", text).strip().rstrip("%").strip()
        got_list = _child_numbers(raw, 1)
        got = got_list[0] if got_list and len(got_list) == 1 else None
        if ref is None or got is None:
            return Verdict(False, _msg("one_number"))
        return Verdict(_close(got, ref), "")
    ref = _numbers(q.answer)
    if ref is None:
        # Referenz ist keine reine Zahl (enthält Text): Textvergleich
        return _judge_short(q, text)
    got = _child_numbers(text, len(ref))
    if got is None:
        return Verdict(False, _msg("numbers_only"))
    if len(got) != len(ref):
        return Verdict(False, _msg("need_n", n=len(ref)) if len(ref) > 1 else _msg("just_one"))
    ok = _match(q, got, ref)
    if not ok and "." in text:
        # „3.717“ kann im Deutschen 3717 oder 3,717 heißen: beide Lesarten gelten lassen
        alt = _child_numbers(text, len(ref), dot_thousands=False)
        if alt is not None and len(alt) == len(ref):
            ok = _match(q, alt, ref)
    return Verdict(ok, "")


def _match(q: Question, got: list[Fraction], ref: list[Fraction]) -> bool:
    if q.unordered:
        remaining = list(ref)
        for g in got:
            hit = next((r for r in remaining if _close(g, r)), None)
            if hit is None:
                return False
            remaining.remove(hit)
        return True
    return all(_close(g, r) for g, r in zip(got, ref))


_MSG = {
    "one_number": {"de": "Bitte eine Zahl eingeben.", "en": "Please enter a number.", "zh": "请填一个数"},
    "numbers_only": {"de": "Bitte nur Zahlen eingeben (Brüche als 3/8).",
                     "en": "Please enter numbers only (fractions like 3/8).", "zh": "请只填数字（分数写成 3/8 的样子）"},
    "need_n": {"de": "Hier gehören {n} Zahlen hin (mit ; trennen).", "en": "This needs {n} numbers (separate with ;).",
               "zh": "需要填 {n} 个数"},
    "just_one": {"de": "Hier gehört nur eine Zahl hin.", "en": "Only one number is needed here.", "zh": "只需要填一个数"},
    "pick_one": {"de": "Bitte eine Antwort auswählen.", "en": "Please pick an answer.", "zh": "请选一个答案"},
    "write_answer": {"de": "Bitte eine Antwort aufschreiben.", "en": "Please write your answer.", "zh": "请写下你的答案"},
    "self_check": {"de": "Vergleiche mit der Musterlösung und entscheide selbst.",
                   "en": "Compare with the model answer and decide yourself.", "zh": "对照参考答案，自己判断对不对"},
}


def _msg(key: str, **kw) -> str:
    from .i18n import loc
    text = loc(_MSG[key])
    return text.format(**kw) if kw else text


def _judge_choice(q: Question, text: str) -> Verdict:
    key = normalize_text(text).upper()
    if not key:
        return Verdict(False, _msg("pick_one"))
    key = key[0]
    return Verdict(key == q.answer.strip().upper(), "")


def _judge_short(q: Question, text: str) -> Verdict:
    got = normalize_text(text)
    if not got:
        return Verdict(False, _msg("write_answer"))
    refs = {normalize_text(q.answer)} | {normalize_text(a) for a in q.accept}
    return Verdict(got in refs, "")


def judge(q: Question, text: str) -> Verdict:
    if q.type == "self":
        return Verdict(None, _msg("self_check"))
    if q.type == "choice":
        return _judge_choice(q, text)
    if q.type == "numeric":
        return _judge_numeric(q, text)
    return _judge_short(q, text)
