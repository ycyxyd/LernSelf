"""掌握度模型、间隔复习和每日学习计划。

掌握度用贝叶斯知识追踪（BKT）：每个知识点一个「已掌握」概率 p。
    答对：p' = p(1-slip) / [p(1-slip) + (1-p)guess]
    答错：p' = p·slip / [p·slip + (1-p)(1-guess)]
    然后考虑这一题本身带来的学习：p'' = p' + (1-p')·learn
达到 MASTERED 后进入间隔复习：1、3、7、16、35 天。
"""
from __future__ import annotations

import time
from dataclasses import dataclass
from typing import Any, Optional

from .content import ContentStore, Question
from .i18n import grade_label, tr

SLIP = 0.1
LEARN = 0.12
MASTERED = 0.95
REVIEW_DAYS = [1, 3, 7, 16, 35]
DAY = 86400


def guess_rate(q: Question) -> float:
    if q.type == "choice" and q.choices:
        return min(0.5, 1.0 / len(q.choices))
    if q.type == "self":
        return 0.3
    return 0.05


def bkt_update(p: float, correct: bool, guess: float, slip: float = SLIP, learn: float = LEARN) -> float:
    p = min(max(p, 0.001), 0.999)
    if correct:
        post = p * (1 - slip) / (p * (1 - slip) + (1 - p) * guess)
    else:
        post = p * slip / (p * slip + (1 - p) * (1 - guess))
    return min(0.999, post + (1 - post) * learn)


def stars(p: float) -> int:
    if p >= MASTERED:
        return 3
    if p >= 0.8:
        return 2
    if p >= 0.55:
        return 1
    return 0


@dataclass
class TopicState:
    topic: str
    p: float = 0.3
    attempts: int = 0
    correct: int = 0
    last_at: float = 0.0
    review_step: int = -1        # -1：还没进复习
    next_review: float = 0.0
    source: str = "practice"

    def public(self, now: Optional[float] = None) -> dict[str, Any]:
        now = now or time.time()
        return {"topic": self.topic, "p": round(self.p, 3), "stars": stars(self.p),
                "attempts": self.attempts, "correct": self.correct,
                "due": self.review_step >= 0 and self.next_review <= now,
                "nextReview": self.next_review or None}


def record(state: TopicState, q: Question, correct: bool, now: Optional[float] = None,
           context: str = "practice") -> TopicState:
    now = now or time.time()
    state.attempts += 1
    state.correct += int(correct)
    before = state.p
    state.p = bkt_update(state.p, correct, guess_rate(q))
    state.last_at = now
    if context == "review" or state.review_step >= 0:
        if correct and state.p >= MASTERED:
            state.review_step = min(state.review_step + 1, len(REVIEW_DAYS) - 1)
            state.next_review = now + REVIEW_DAYS[state.review_step] * DAY
        elif not correct:
            state.review_step = 0
            state.p = min(state.p, 0.7)
            state.next_review = now + DAY
    elif state.p >= MASTERED and before < MASTERED:
        state.review_step = 0
        state.next_review = now + REVIEW_DAYS[0] * DAY
    return state


def from_diagnosis(beliefs: dict[str, float], tested: dict[str, str]) -> dict[str, float]:
    """诊断结论换算成掌握度初值。只采用直接测过的点和推断很确定的点。"""
    out = {}
    for tid, p in beliefs.items():
        if tid in tested:
            out[tid] = {"mastered": 0.9, "shaky": 0.55, "weak": 0.1}.get(tested[tid], p)
        elif p >= 0.85:
            out[tid] = 0.85
        elif p <= 0.28:
            out[tid] = 0.15
    return out


def pick_practice(store: ContentStore, tid: str, p: float, recent: set[str], rnd_key: int = 0) -> Optional[Question]:
    pool = store.by_topic.get(tid, [])
    if not pool:
        return None
    want = 1 if p < 0.45 else (2 if p < 0.85 else 3)
    fresh = [q for q in pool if q.id not in recent] or pool
    fresh.sort(key=lambda q: (abs(q.level - want), q.id))
    best = [q for q in fresh if abs(q.level - want) == abs(fresh[0].level - want)]
    return best[rnd_key % len(best)]


def daily_plan(store: ContentStore, states: dict[str, TopicState], *, grade: int, subjects: list[str],
               path: list[str], now: Optional[float] = None, size: int = 5,
               viewer: Optional[str] = None, learning_paths: Optional[list[tuple[str, list[str]]]] = None
               ) -> list[dict[str, Any]]:
    """Was heute dran ist: fällige Wiederholungen, Lücken aus dem Einstufungstest, nächste Schritte in
    KI-Lernpfaden, dann Neues aus der eigenen Klasse.

    learning_paths: [(Name des Lernpfads, Themen-IDs in Lernreihenfolge)]
    """
    now = now or time.time()
    plan: list[dict[str, Any]] = []
    used: set[str] = set()
    topics = store.topics

    def add(tid: str, kind: str, why: str, path_id: str = "") -> None:
        if tid in used or tid not in topics or not store.testable(tid) or not store.visible(tid, viewer):
            return
        used.add(tid)
        t = topics[tid]
        st = states.get(tid)
        plan.append({"topic": tid, "name": t.name, "subject": t.subject, "kind": kind, "why": why,
                     "stars": stars(st.p) if st else 0, "gradeLabel": grade_label(t.grade),
                     "path": t.path_id or None})

    due = sorted((s for s in states.values() if s.review_step >= 0 and s.next_review <= now
                  and topics.get(s.topic) and store.visible(s.topic, viewer)
                  and (topics[s.topic].subject in subjects or topics[s.topic].owner)),
                 key=lambda s: s.next_review)
    for s in due[:2]:
        add(s.topic, "review", tr("plan.review"))

    for tid in path:
        st = states.get(tid)
        if st and st.p >= MASTERED:
            continue
        # erst wenn die harten Voraussetzungen sitzen
        if any((states.get(p).p if states.get(p) else 0.5) < 0.55
               for p, strength in store.prereqs.get(tid, []) if strength == "hard" and p in path):
            continue
        add(tid, "fix", tr("plan.fix"))
        if len(plan) >= size - 1:
            break

    # KI-Lernpfade: pro Lernpfad das erste Thema, dessen Voraussetzungen sitzen
    for name, ids in learning_paths or []:
        if len(plan) >= size:
            break
        for tid in ids:
            st = states.get(tid)
            if tid in used or (st and st.p >= 0.8):
                continue
            ok = all((states.get(p).p if states.get(p) else 0.0) >= 0.6
                     for p, strength in store.prereqs.get(tid, []) if strength == "hard")
            if ok:
                add(tid, "new", tr("plan.path", name=name))
                break

    if len(plan) < size:
        frontier = []
        for tid, t in topics.items():
            if t.owner or t.subject not in subjects or t.grade != grade or tid in used:
                continue
            st = states.get(tid)
            if st and st.p >= 0.8:
                continue
            ok = all((states.get(p).p if states.get(p) else (0.8 if topics[p].grade < grade else 0.0)) >= 0.6
                     for p, strength in store.prereqs.get(tid, []) if strength == "hard")
            if ok:
                frontier.append(tid)
        frontier.sort(key=store.sort_key)
        per_subject: dict[str, int] = {}
        for tid in frontier:
            sub = topics[tid].subject
            if per_subject.get(sub, 0) >= 2:
                continue
            per_subject[sub] = per_subject.get(sub, 0) + 1
            add(tid, "new", tr("plan.new"))
            if len(plan) >= size:
                break
    return plan
