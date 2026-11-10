"""自适应摸底诊断（LernSelf 自己的实现）。

思路：把诊断范围里每个知识点的「已掌握」概率当作信念值。
每一步选一个「问了最能减少不确定性」的知识点出题：
  - 答对：这个点和它的先修都更可能已掌握；
  - 答错：依赖它的后续知识点更可能没掌握，它的先修变成值得检查的对象。
每个知识点最多两道题：第一题错了马上出一道更容易的确认题，避免手滑误判；
针对单个目标的诊断里，目标点第一题是选择题并且答对了，再出一道确认题，避免蒙对。
题量用完或没有不确定的点时结束，输出根因（没掌握且先修都没问题的点）和学习路径。

会话是纯 JSON，可以存数据库，也可以按作答记录重放。
"""
from __future__ import annotations

import hashlib
import math
import random
import uuid
from typing import Any, Optional

from .content import ContentStore
from .i18n import grade_label

MASTERED = 0.8
WEAK = 0.3
DEFAULT_BUDGET = 15
SCREEN_BUDGET = 30
ANCESTOR_DEPTH = 4


def _prior(store: ContentStore, tid: str, ref_grade: int, known: dict[str, float]) -> float:
    if tid in known:
        return known[tid]
    gap = ref_grade - store.topics[tid].grade
    # 越低年级的先修，默认越可能已经会了
    return max(0.5, min(0.85, 0.5 + 0.1 * gap))


def create(store: ContentStore, targets: list[str], *, mode: str = "target",
           budget: Optional[int] = None, known: Optional[dict[str, float]] = None,
           seed: Optional[str] = None) -> dict[str, Any]:
    targets = [t for t in dict.fromkeys(targets) if t in store.topics]
    if not targets:
        raise ValueError("no topics to diagnose")
    known = known or {}
    ref_grade = max(store.topics[t].grade for t in targets)
    if mode in ("screen", "path"):
        # 整册/整单元筛查：范围是目标本身，加上离目标 1 步的先修，用来定位根因
        scope = set(targets) | store.ancestors_within(targets, 1)
    else:
        scope = set(targets) | store.ancestors_within(targets, ANCESTOR_DEPTH)
    order = store.topo_sort(scope)
    belief = {t: _prior(store, t, ref_grade, known) for t in order}
    for t in targets:
        belief[t] = min(belief[t], 0.5) if t not in known else known[t]
    return {
        "id": uuid.uuid4().hex,
        "mode": mode,
        "targets": targets,
        "order": order,
        "belief": belief,
        "asked": {},          # tid -> [{"q": qid, "ok": bool}]
        "log": [],            # [{"t": tid, "q": qid, "ok": bool, "a": text}]
        "budget": int(budget or (SCREEN_BUDGET if mode == "screen" else
                                 min(SCREEN_BUDGET, 2 * len(order) + 2) if mode == "path" else DEFAULT_BUDGET)),
        "seed": seed or uuid.uuid4().hex[:8],
        "current": None,
        "done": False,
    }


# ---------------------------------------------------------------------- 选题

def _uncertain(p: float) -> bool:
    return WEAK < p < MASTERED


def _entropy(p: float) -> float:
    p = min(max(p, 1e-6), 1 - 1e-6)
    return -(p * math.log2(p) + (1 - p) * math.log2(1 - p))


def _needs_confirm(s: dict[str, Any], tid: str) -> bool:
    """选择题有蒙对的可能：单目标诊断里，目标点第一题选择题答对后再确认一次。"""
    a = s["asked"].get(tid, [])
    return (len(a) == 1 and a[0]["ok"] and a[0].get("g", False)
            and s["mode"] == "target" and tid in s["targets"])


def _concluded(s: dict[str, Any], tid: str) -> bool:
    a = s["asked"].get(tid, [])
    if len(a) >= 2:
        return True
    # 待确认的目标点由 apply() 把信念值放在不确定区间；没有确认题时 apply() 直接按答对处理
    return len(a) == 1 and a[0]["ok"] and not (_needs_confirm(s, tid) and s["belief"][tid] < MASTERED)


def _pick_topic(store: ContentStore, s: dict[str, Any]) -> Optional[str]:
    # 第一题答错的点、可能蒙对的目标点，马上出确认题
    for tid, a in s["asked"].items():
        if len(a) == 1 and (not a[0]["ok"] or _needs_confirm(s, tid)) and _question_for(store, s, tid, 2):
            return tid
    scope = set(s["order"])
    targets = set(s["targets"])
    best, best_score = None, -1.0
    for pos, tid in enumerate(s["order"]):
        p = s["belief"][tid]
        if not store.testable(tid) or _concluded(s, tid) or not _uncertain(p):
            continue
        if _question_for(store, s, tid, len(s["asked"].get(tid, [])) + 1) is None:
            continue
        anc = [a for a in store.ancestors(tid) if a in scope and _uncertain(s["belief"][a])]
        desc = [d for d in store.descendants(tid) if d in scope and _uncertain(s["belief"][d])]
        # 答对能定下多少先修，答错能定下多少后续
        gain = 1 + p * len(anc) + (1 - p) * len(desc)
        score = _entropy(p) * gain * (1.4 if tid in targets else 1.0) - pos * 1e-6
        if score > best_score:
            best, best_score = tid, score
    return best


def _rng(s: dict[str, Any], tid: str, n: int) -> random.Random:
    h = hashlib.sha256(f"{s['seed']}|{tid}|{n}".encode()).hexdigest()
    return random.Random(int(h[:12], 16))


def _question_for(store: ContentStore, s: dict[str, Any], tid: str, attempt: int):
    prev = s["asked"].get(tid, [])
    used = {x["q"] for x in prev}
    pool = [q for q in store.by_topic.get(tid, []) if q.id not in used and q.type != "self"]
    if not pool:
        pool = [q for q in store.by_topic.get(tid, []) if q.id not in used]
    if not pool:
        return None
    if attempt == 1 or (prev and prev[0]["ok"]):
        # 第一题，或者确认“不是蒙对的”：用标准难度
        cand = [q for q in pool if q.level <= 2] or pool
    else:
        low = min(q.level for q in pool)
        cand = [q for q in pool if q.level == low]
    return _rng(s, tid, attempt).choice(sorted(cand, key=lambda q: q.id))


def next_item(store: ContentStore, s: dict[str, Any]) -> Optional[dict[str, Any]]:
    if s["done"]:
        return None
    if s["current"]:
        q = store.questions.get(s["current"]["q"])
        if q:
            return {"topic": s["current"]["t"], "question": q, "attempt": s["current"]["n"]}
    if len(s["log"]) >= s["budget"]:
        s["done"] = True
        return None
    tid = _pick_topic(store, s)
    if tid is None:
        s["done"] = True
        return None
    n = len(s["asked"].get(tid, [])) + 1
    q = _question_for(store, s, tid, n)
    if q is None:
        s["done"] = True
        return None
    s["current"] = {"t": tid, "q": q.id, "n": n}
    return {"topic": tid, "question": q, "attempt": n}


# ---------------------------------------------------------------------- 更新

def apply(store: ContentStore, s: dict[str, Any], correct: bool, answer_text: str = "") -> None:
    cur = s.get("current")
    if not cur:
        raise ValueError("当前没有待作答的题目")
    tid, qid = cur["t"], cur["q"]
    s["current"] = None
    q = store.questions.get(qid)
    guessable = bool(q and q.type == "choice")
    s["asked"].setdefault(tid, []).append({"q": qid, "ok": bool(correct), "g": guessable})
    s["log"].append({"t": tid, "q": qid, "ok": bool(correct), "a": answer_text[:200]})
    attempts = s["asked"][tid]
    b = s["belief"]
    prior = b[tid]
    scope = set(s["order"])

    def lift_ancestors(level_hard: float, level_soft: float) -> None:
        # 沿先修边往上：hard 边提升到 level_hard，soft 边提升到 level_soft，逐层衰减
        if s["mode"] == "path":
            # KI-Lernpfad: wenige Themen, Voraussetzungen von der KI geschätzt. Eine richtige Antwort hebt die
            # Voraussetzungen nur an, entschieden wird jedes Thema mit einer eigenen Aufgabe.
            level_hard, level_soft = min(level_hard, 0.74), min(level_soft, 0.7)
        frontier = [(tid, 1.0)]
        seen = set()
        while frontier:
            node, factor = frontier.pop()
            for p, strength in store.prereqs.get(node, []):
                if p not in scope or p in seen:
                    continue
                seen.add(p)
                target = (level_hard if strength == "hard" else level_soft) * factor + (1 - factor) * b[p]
                if not s["asked"].get(p):
                    b[p] = max(b[p], target)
                frontier.append((p, factor * 0.97))

    first_ok = attempts[0]["ok"]
    if correct and len(attempts) == 1 and _needs_confirm(s, tid) and _question_for(store, s, tid, 2) is not None:
        b[tid] = 0.75            # 选择题答对，可能是蒙的：先不下结论，等确认题
        lift_ancestors(0.8, 0.75)
    elif correct and len(attempts) == 1:
        b[tid] = 0.92
        # 第一题就答对：硬先修基本可以认定已掌握，软先修也大概率会，不再逐个去问
        lift_ancestors(0.9, 0.84)
    elif correct and first_ok:
        b[tid] = 0.93            # 两题都对：确认掌握
        lift_ancestors(0.9, 0.84)
    elif correct:
        b[tid] = 0.62            # 第二题才对：不稳
        lift_ancestors(0.82, 0.7)
    elif len(attempts) == 2 and first_ok:
        b[tid] = 0.5             # 第一题对、确认题错：不稳，先修不再往上提
    elif len(attempts) == 1 and prior > 0.45 and _question_for(store, s, tid, 2) is not None:
        b[tid] = 0.4             # 本来以为会，却错了：出一道确认题，避免手滑误判
    else:
        b[tid] = 0.08            # 确认没掌握
        for d in store.descendants(tid):
            if d in scope and not s["asked"].get(d):
                b[d] = min(b[d], 0.28)   # 先修没掌握，后续基本也不会，不再单独测
        added = False
        for p, strength in store.prereqs.get(tid, []):
            if p not in scope:
                # 范围边界上的点没掌握：把它的先修拉进范围，继续往低年级追
                if s["mode"] == "screen" and strength != "hard":
                    continue
                b[p] = 0.6
                scope.add(p)
                added = True
            if not s["asked"].get(p):
                # 先修变成可疑对象：拉回不确定区间，hard 边更可疑
                b[p] = min(b[p], 0.55 if strength == "hard" else 0.7)
        if added:
            s["order"] = store.topo_sort(scope)


def replay(store: ContentStore, targets: list[str], answers: list[bool], **kw) -> dict[str, Any]:
    s = create(store, targets, **kw)
    for ok in answers:
        if next_item(store, s) is None:
            break
        apply(store, s, ok)
    return s


# ---------------------------------------------------------------------- 结果

def status_of(s: dict[str, Any], tid: str) -> str:
    p = s["belief"][tid]
    a = s["asked"].get(tid, [])
    if p >= MASTERED:
        return "mastered"
    if p <= WEAK or (len(a) == 1 and not a[0]["ok"] and s["done"]):
        return "weak"
    if a and any(x["ok"] for x in a):
        return "shaky"
    return "unknown"


def summarize(store: ContentStore, s: dict[str, Any]) -> dict[str, Any]:
    order = s["order"]
    st = {t: status_of(s, t) for t in order}
    scope = set(order)
    weak = [t for t in order if st[t] == "weak"]
    shaky = [t for t in order if st[t] == "shaky"]
    roots = [t for t in weak if not any(st.get(p) == "weak" for p, _ in store.prereqs.get(t, []) if p in scope)]

    # 学习路径：从根因和不稳的点出发，走到目标为止，经过的、还没掌握的点
    toward_targets = set(s["targets"])
    for t in s["targets"]:
        toward_targets |= store.ancestors(t)
    reach: set[str] = set()
    for r in roots + shaky:
        reach.add(r)
        reach |= {d for d in store.descendants(r) if d in scope}
    # topo_sort 本身用年级、学期、教材顺序做同层排序，所以既保证先修在前，也贴近课本顺序
    path_ids = [t for t in store.topo_sort(reach & toward_targets & scope) if st[t] != "mastered"]

    def brief(t: str) -> dict[str, Any]:
        topic = store.topics[t]
        return {"id": t, "name": topic.name, "grade": topic.grade,
                "gradeLabel": grade_label(topic.grade), "unit": topic.unit,
                "status": st[t], "isRoot": t in roots, "isTarget": t in s["targets"]}

    correct = sum(1 for x in s["log"] if x["ok"])
    return {
        "id": s["id"], "mode": s["mode"], "done": s["done"],
        "asked": len(s["log"]), "budget": s["budget"], "correct": correct,
        "targets": [brief(t) for t in s["targets"]],
        "roots": [brief(t) for t in roots],
        "path": [brief(t) for t in path_ids],
        "counts": {k: sum(1 for t in order if st[t] == k) for k in ("mastered", "shaky", "weak", "unknown")},
        "beliefs": {t: round(s["belief"][t], 3) for t in order},
        "tested": {t: st[t] for t in s["asked"]},
    }
