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
    return s.lower()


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


def _close(a: Fraction, b: Fraction) -> bool:
    if a == b:
        return True
    tol = max(abs(b) * Fraction(1, 1000), Fraction(1, 10**6))
    return abs(a - b) <= tol


def _judge_numeric(q: Question, text: str) -> Verdict:
    if q.percent:
        # 答案写百分数的数值部分：填 50 或 50% 都对，填 0.5 不对
        ref = parse_number(q.answer)
        raw = unicodedata.normalize("NFKC", text).strip().rstrip("%")
        got = parse_number(raw)
        if ref is None or got is None:
            return Verdict(False, "请填一个数")
        return Verdict(_close(got, ref), "")
    ref = _numbers(q.answer)
    if ref is None:
        # 参考答案不是纯数字（比如带文字），退回文本比较
        return _judge_short(q, text)
    got = _numbers(text)
    if got is None:
        return Verdict(False, "请只填数字（分数写成 3/8 的样子）")
    if len(got) != len(ref):
        return Verdict(False, f"需要填 {len(ref)} 个数" if len(ref) > 1 else "只需要填一个数")
    if q.unordered:
        remaining = list(ref)
        for g in got:
            hit = next((r for r in remaining if _close(g, r)), None)
            if hit is None:
                return Verdict(False, "")
            remaining.remove(hit)
        return Verdict(True, "")
    return Verdict(all(_close(g, r) for g, r in zip(got, ref)), "")


def _judge_choice(q: Question, text: str) -> Verdict:
    key = normalize_text(text).upper()
    if not key:
        return Verdict(False, "请选一个答案")
    key = key[0]
    return Verdict(key == q.answer.strip().upper(), "")


def _judge_short(q: Question, text: str) -> Verdict:
    got = normalize_text(text)
    if not got:
        return Verdict(False, "请写下你的答案")
    refs = {normalize_text(q.answer)} | {normalize_text(a) for a in q.accept}
    return Verdict(got in refs, "")


def judge(q: Question, text: str) -> Verdict:
    if q.type == "self":
        return Verdict(None, "对照参考答案，自己判断对不对")
    if q.type == "choice":
        return _judge_choice(q, text)
    if q.type == "numeric":
        return _judge_numeric(q, text)
    return _judge_short(q, text)
