"""内容包加载、许可开关和知识图谱。

内容包目录结构（格式见 docs/CONTENT-PACK.md）：
    pack.json       元数据和许可信息
    topics.json     知识点
    edges.json      先修边 {from: 先修, to: 后续, strength: hard|soft}
    questions.json  题目
"""
from __future__ import annotations

import json
import logging
import os
from collections import defaultdict
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Iterable

log = logging.getLogger(__name__)

SUBJECT_ORDER = ["math", "chinese", "english", "physics"]
GRADE_LABELS = {
    1: "一年级", 2: "二年级", 3: "三年级", 4: "四年级", 5: "五年级", 6: "六年级",
    7: "七年级", 8: "八年级", 9: "九年级", 10: "高一", 11: "高二", 12: "选必一",
    13: "选必二", 14: "选必三", 15: "选必四", 16: "高中拓展",
}


class LicenseBlocked(Exception):
    """内容包的许可不允许在当前模式下使用。"""


@dataclass
class Pack:
    id: str
    name: str
    version: str
    license: dict[str, Any]
    subjects: list[dict[str, str]]
    review_status: str
    path: Path

    @property
    def commercial(self) -> bool:
        return bool(self.license.get("commercial"))

    def public(self) -> dict[str, Any]:
        return {
            "id": self.id, "name": self.name, "version": self.version,
            "license": {k: self.license.get(k) for k in ("spdx", "url", "commercial", "attribution", "source")},
            "subjects": self.subjects, "review_status": self.review_status,
        }


@dataclass
class Topic:
    id: str
    pack: str
    subject: str
    name: str
    grade: int
    term: str
    unit: str
    domain: str
    kind: str
    summary: str
    goals: list[str]
    order: int

    def public(self) -> dict[str, Any]:
        return {
            "id": self.id, "subject": self.subject, "name": self.name, "grade": self.grade,
            "gradeLabel": GRADE_LABELS.get(self.grade, str(self.grade)), "term": self.term,
            "unit": self.unit, "domain": self.domain, "kind": self.kind,
            "summary": self.summary, "goals": self.goals,
        }


@dataclass
class Question:
    id: str
    topic: str
    level: int
    type: str
    prompt: str
    answer: str
    explanation: str = ""
    choices: list[dict[str, str]] = field(default_factory=list)
    accept: list[str] = field(default_factory=list)
    unordered: bool = False
    percent: bool = False
    figure: str = ""

    def for_learner(self) -> dict[str, Any]:
        """发给孩子的题目，不含答案和解析。"""
        out: dict[str, Any] = {"id": self.id, "topic": self.topic, "level": self.level,
                               "type": self.type, "prompt": self.prompt}
        if self.choices:
            out["choices"] = self.choices
        if self.figure:
            out["figure"] = self.figure
        if self.percent:
            out["percent"] = True
        return out

    def reveal(self) -> dict[str, Any]:
        return {"answer": self.answer, "explanation": self.explanation,
                "answerText": self.answer_text()}

    def answer_text(self) -> str:
        if self.type == "choice":
            for c in self.choices:
                if c["key"] == self.answer:
                    return f"{c['key']}. {c['text']}"
        return self.answer


class ContentStore:
    """所有已加载内容包合并成一张图。"""

    def __init__(self, packs_dir: Path, commercial: bool) -> None:
        self.packs_dir = Path(packs_dir)
        self.commercial = commercial
        self.packs: dict[str, Pack] = {}
        self.blocked: list[dict[str, Any]] = []
        self.topics: dict[str, Topic] = {}
        self.questions: dict[str, Question] = {}
        self.by_topic: dict[str, list[Question]] = defaultdict(list)
        self.prereqs: dict[str, list[tuple[str, str]]] = defaultdict(list)     # topic -> [(prereq, strength)]
        self.dependents: dict[str, list[tuple[str, str]]] = defaultdict(list)  # topic -> [(dependent, strength)]
        self._anc: dict[str, frozenset[str]] = {}
        self._desc: dict[str, frozenset[str]] = {}
        self.load()

    # ------------------------------------------------------------------ 加载
    def load(self) -> None:
        if not self.packs_dir.exists():
            log.warning("内容包目录不存在：%s", self.packs_dir)
            return
        dirs = sorted(p for p in self.packs_dir.iterdir() if (p / "pack.json").exists())
        enabled = {x.strip() for x in os.environ.get("LERNSELF_PACKS", "").split(",") if x.strip()}
        metas = []
        for d in dirs:
            try:
                meta = json.loads((d / "pack.json").read_text(encoding="utf-8"))
            except Exception:
                log.exception("pack.json 读取失败：%s", d)
                continue
            if enabled and meta.get("id") not in enabled:
                continue
            metas.append((bool(meta.get("fallback")), d, meta))
        # 先加载正式内容包；示例包（fallback=true）只在它的学科没有正式内容时才加载
        for fallback, d, meta in sorted(metas, key=lambda x: x[0]):
            if fallback:
                covered = {t.subject for t in self.topics.values()}
                if all(s["id"] in covered for s in meta.get("subjects", [])):
                    continue
            try:
                self._load_pack(d)
            except LicenseBlocked as e:
                log.warning("%s", e)
            except Exception:  # 单个包损坏不影响其它包
                log.exception("内容包加载失败：%s", d)
        self._check_acyclic()
        log.info("内容包 %s；知识点 %d，题目 %d", list(self.packs), len(self.topics), len(self.questions))

    def _load_pack(self, d: Path) -> None:
        meta = json.loads((d / "pack.json").read_text(encoding="utf-8"))
        pack = Pack(id=meta["id"], name=meta.get("name", meta["id"]), version=str(meta.get("version", "")),
                    license=meta.get("license", {}), subjects=meta.get("subjects", []),
                    review_status=meta.get("review_status", "unknown"), path=d)
        if self.commercial and not pack.commercial:
            self.blocked.append({"id": pack.id, "name": pack.name, "license": pack.license.get("spdx"),
                                 "reason": "商用模式下不加载非商用许可的内容包"})
            raise LicenseBlocked(f"跳过内容包 {pack.id}：许可 {pack.license.get('spdx')} 不允许商用")
        if pack.id in self.packs:
            raise ValueError(f"内容包 id 重复：{pack.id}")

        topics = json.loads((d / "topics.json").read_text(encoding="utf-8"))
        new_ids = set()
        base = len(self.packs) * 1_000_000
        for i, t in enumerate(topics):
            if t["id"] in self.topics:
                raise ValueError(f"知识点 id 冲突：{t['id']}（包 {pack.id}）")
            self.topics[t["id"]] = Topic(
                id=t["id"], pack=pack.id, subject=t.get("subject", "math"), name=t["name"],
                grade=int(t.get("grade") or 0), term=t.get("term", ""), unit=t.get("unit", ""),
                domain=t.get("domain", ""), kind=t.get("kind", ""), summary=t.get("summary", ""),
                goals=list(t.get("goals", [])), order=base + int(t.get("order", i)),
            )
            new_ids.add(t["id"])
        for e in json.loads((d / "edges.json").read_text(encoding="utf-8")):
            a, b = e["from"], e["to"]
            if a not in self.topics or b not in self.topics or a == b:
                continue
            s = "soft" if e.get("strength") == "soft" else "hard"
            self.prereqs[b].append((a, s))
            self.dependents[a].append((b, s))
        for q in json.loads((d / "questions.json").read_text(encoding="utf-8")):
            if q.get("topic") not in new_ids:
                continue
            item = Question(
                id=q["id"], topic=q["topic"], level=int(q.get("level", 2)), type=q.get("type", "short"),
                prompt=q.get("prompt", ""), answer=str(q.get("answer", "")), explanation=q.get("explanation", ""),
                choices=list(q.get("choices", [])), accept=list(q.get("accept", [])),
                unordered=bool(q.get("unordered")), percent=bool(q.get("percent")), figure=q.get("figure", ""),
            )
            self.questions[item.id] = item
            self.by_topic[item.topic].append(item)
        for lst in self.prereqs.values():
            lst.sort(key=lambda x: (x[1] != "hard", self.topics[x[0]].order))
        self.packs[pack.id] = pack

    def _check_acyclic(self) -> None:
        state: dict[str, int] = {}

        def visit(n: str) -> None:
            stack = [(n, iter(self.prereqs.get(n, [])))]
            state[n] = 1
            while stack:
                node, it = stack[-1]
                nxt = next(it, None)
                if nxt is None:
                    state[node] = 2
                    stack.pop()
                    continue
                p = nxt[0]
                if state.get(p) == 1:
                    raise ValueError(f"先修图有环：{node} -> {p}")
                if p not in state:
                    state[p] = 1
                    stack.append((p, iter(self.prereqs.get(p, []))))

        for tid in self.topics:
            if tid not in state:
                visit(tid)

    # ------------------------------------------------------------------ 图查询
    def ancestors(self, tid: str) -> frozenset[str]:
        if tid in self._anc:
            return self._anc[tid]
        out: set[str] = set()
        stack = [p for p, _ in self.prereqs.get(tid, [])]
        while stack:
            p = stack.pop()
            if p in out:
                continue
            out.add(p)
            stack.extend(x for x, _ in self.prereqs.get(p, []))
        self._anc[tid] = frozenset(out)
        return self._anc[tid]

    def descendants(self, tid: str) -> frozenset[str]:
        if tid in self._desc:
            return self._desc[tid]
        out: set[str] = set()
        stack = [d for d, _ in self.dependents.get(tid, [])]
        while stack:
            d = stack.pop()
            if d in out:
                continue
            out.add(d)
            stack.extend(x for x, _ in self.dependents.get(d, []))
        self._desc[tid] = frozenset(out)
        return self._desc[tid]

    def ancestors_within(self, tids: Iterable[str], depth: int) -> set[str]:
        """离目标 depth 步以内的祖先。"""
        out: set[str] = set()
        frontier = set(tids)
        for _ in range(depth):
            nxt = set()
            for t in frontier:
                for p, _ in self.prereqs.get(t, []):
                    if p not in out:
                        out.add(p)
                        nxt.add(p)
            frontier = nxt
            if not frontier:
                break
        return out

    def topo_sort(self, ids: Iterable[str]) -> list[str]:
        """先修在前；同层按年级、学期、文件顺序。"""
        s = set(ids)
        indeg = {i: sum(1 for p, _ in self.prereqs.get(i, []) if p in s) for i in s}
        ready = sorted((i for i, d in indeg.items() if d == 0), key=self.sort_key)
        out: list[str] = []
        while ready:
            i = ready.pop(0)
            out.append(i)
            changed = False
            for d, _ in self.dependents.get(i, []):
                if d in s:
                    indeg[d] -= 1
                    if indeg[d] == 0:
                        ready.append(d)
                        changed = True
            if changed:
                ready.sort(key=self.sort_key)
        return out

    def sort_key(self, tid: str) -> tuple[int, int, int]:
        t = self.topics[tid]
        return (t.grade, 1 if t.term == "下" else 0, t.order)

    def testable(self, tid: str) -> bool:
        return bool(self.by_topic.get(tid))

    # ------------------------------------------------------------------ 目录
    def subjects(self) -> list[dict[str, Any]]:
        names: dict[str, str] = {}
        for p in self.packs.values():
            for s in p.subjects:
                names.setdefault(s["id"], s["name"])
        grades: dict[str, set[int]] = defaultdict(set)
        counts: dict[str, int] = defaultdict(int)
        for t in self.topics.values():
            grades[t.subject].add(t.grade)
            counts[t.subject] += 1
        ordered = sorted(names, key=lambda s: SUBJECT_ORDER.index(s) if s in SUBJECT_ORDER else 99)
        return [{"id": s, "name": names[s], "topicCount": counts[s],
                 "grades": [{"grade": g, "label": GRADE_LABELS.get(g, str(g))} for g in sorted(grades[s])]}
                for s in ordered if counts[s]]

    def volumes(self, subject: str, grade: int) -> list[dict[str, Any]]:
        """某学科某年级的单元列表（按教材顺序），每个单元带知识点 id。"""
        units: dict[str, list[Topic]] = defaultdict(list)
        for t in self.topics.values():
            if t.subject == subject and t.grade == grade:
                units[t.unit].append(t)
        out = []
        for unit, ts in units.items():
            ts.sort(key=lambda t: t.order)
            out.append({"unit": unit, "term": ts[0].term, "order": ts[0].order,
                        "topics": [t.id for t in ts]})
        out.sort(key=lambda u: (1 if u["term"] == "下" else 0, u["order"]))
        return out

    def search(self, text: str, subject: str | None = None, limit: int = 10) -> list[Topic]:
        text = text.strip().lower()
        if not text:
            return []
        hits = []
        for t in self.topics.values():
            if subject and t.subject != subject:
                continue
            hay = f"{t.name} {t.summary} {t.unit}".lower()
            if text in hay:
                score = 0 if text in t.name.lower() else 1
                hits.append((score, t.grade, t.order, t))
        hits.sort(key=lambda x: x[:3])
        return [h[3] for h in hits[:limit]]

    def topic_detail(self, tid: str) -> dict[str, Any]:
        t = self.topics[tid]
        d = t.public()
        d["prerequisites"] = [{"id": p, "name": self.topics[p].name, "strength": s,
                               "gradeLabel": GRADE_LABELS.get(self.topics[p].grade, "")}
                              for p, s in self.prereqs.get(tid, [])]
        d["next"] = [{"id": x, "name": self.topics[x].name, "strength": s}
                     for x, s in self.dependents.get(tid, [])][:12]
        d["questionCount"] = len(self.by_topic.get(tid, []))
        d["pack"] = t.pack
        return d
