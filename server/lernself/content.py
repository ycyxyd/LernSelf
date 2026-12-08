"""Inhaltspakete, Lizenzschalter und Wissensgraph.

Ein Inhaltspaket (Format siehe docs/CONTENT-PACK.md):
    pack.json       Metadaten und Lizenz
    topics.json     Themen (Wissenspunkte)
    edges.json      Voraussetzungen {from: Voraussetzung, to: Folgethema, strength: hard|soft}
    questions.json  Aufgaben

Textfelder dürfen ein String oder ein Objekt {"de", "en", "zh"} sein. Die Properties unten lösen sie
in der Sprache der aktuellen Anfrage auf (siehe i18n.py), deshalb liefert t.name immer die passende Sprache.

KI-Lernpfade (paths) kommen zur Laufzeit dazu: ihre Themen gehören einem Kind (owner) und sind nur für
dieses Kind sichtbar. Änderungen am Graphen ersetzen die Dictionaries als Ganzes (copy-on-write), damit
gleichzeitige Anfragen nie ein Dictionary sehen, das sich während der Iteration ändert.
"""
from __future__ import annotations

import json
import logging
import os
from collections import defaultdict
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Iterable, Optional

from .i18n import SUBJECT_ORDER, grade_label, lang, loc, subject_name

log = logging.getLogger(__name__)


class LicenseBlocked(Exception):
    """Die Lizenz des Pakets erlaubt die Nutzung im aktuellen Modus nicht."""


@dataclass
class Pack:
    id: str
    name: Any
    version: str
    license: dict[str, Any]
    subjects: list[dict[str, Any]]
    review_status: str
    path: Path

    @property
    def commercial(self) -> bool:
        return bool(self.license.get("commercial"))

    def public(self) -> dict[str, Any]:
        lic = {k: loc(self.license.get(k)) for k in ("spdx", "url", "commercial", "attribution", "source")}
        return {
            "id": self.id, "name": loc(self.name), "version": self.version, "license": lic,
            "subjects": [{"id": s["id"], "name": subject_name(s["id"], s.get("name"))} for s in self.subjects],
            "review_status": self.review_status,
        }


@dataclass
class Topic:
    id: str
    pack: str
    subject: str
    name_: Any
    grade: int
    term: str
    unit_: Any
    domain_: Any
    kind: str
    summary_: Any
    goals_: Any
    order: int
    owner: str = ""          # Kind-ID bei KI-Lernpfaden, sonst leer (für alle sichtbar)
    path_id: str = ""
    diagnostic: dict[str, Any] | None = None   # Diagnosefrage aus cn-math-taxonomy (Frage, Antwort)
    standards: list[str] = field(default_factory=list)
    links: list[dict[str, str]] = field(default_factory=list)   # Querbezüge zu anderen Themen mit Begründung

    @property
    def name(self) -> str:
        return loc(self.name_) or ""

    @property
    def unit(self) -> str:
        return loc(self.unit_) or ""

    @property
    def domain(self) -> str:
        return loc(self.domain_) or ""

    @property
    def summary(self) -> str:
        return loc(self.summary_) or ""

    @property
    def goals(self) -> list[str]:
        g = self.goals_
        if isinstance(g, dict):
            g = loc(g)
        return [str(loc(x)) for x in (g or [])]

    def public(self) -> dict[str, Any]:
        return {
            "id": self.id, "subject": self.subject, "subjectName": subject_name(self.subject),
            "name": self.name, "grade": self.grade, "gradeLabel": grade_label(self.grade), "term": self.term,
            "unit": self.unit, "domain": self.domain, "kind": self.kind,
            "summary": self.summary, "goals": self.goals, "path": self.path_id or None,
            "standards": self.standards, "links": self.links,
        }


@dataclass
class Question:
    id: str
    topic: str
    level: int
    type: str
    prompt_: Any
    answer_: Any
    explanation_: Any = ""
    choices_: list[dict[str, Any]] = field(default_factory=list)
    accept_: Any = field(default_factory=list)
    unordered: bool = False
    percent: bool = False
    figure: str = ""
    hide_choice_text: bool = False   # Auswahl nur über Bilder (Text würde die Lösung verraten)

    @property
    def prompt(self) -> str:
        return loc(self.prompt_) or ""

    @property
    def answer(self) -> str:
        return str(loc(self.answer_) or "")

    @property
    def explanation(self) -> str:
        return loc(self.explanation_) or ""

    @property
    def choices(self) -> list[dict[str, str]]:
        out = []
        for c in self.choices_:
            item = {"key": c["key"], "text": str(loc(c.get("text", "")))}
            if c.get("figure"):
                item["figure"] = c["figure"]
            out.append(item)
        return out

    @property
    def accept(self) -> list[str]:
        a = self.accept_
        if isinstance(a, dict):
            a = loc(a)
        return [str(x) for x in (a or [])]

    def for_learner(self) -> dict[str, Any]:
        """Aufgabe für das Kind, ohne Lösung und Erklärung."""
        out: dict[str, Any] = {"id": self.id, "topic": self.topic, "level": self.level,
                               "type": self.type, "prompt": self.prompt}
        if self.choices_:
            out["choices"] = self.choices
        if self.figure:
            out["figure"] = self.figure
        if self.hide_choice_text:
            out["hideChoiceText"] = True
        if self.percent:
            out["percent"] = True
        return out

    def reveal(self) -> dict[str, Any]:
        return {"answer": self.answer, "explanation": self.explanation, "answerText": self.answer_text()}

    def answer_text(self) -> str:
        if self.type == "choice":
            for c in self.choices:
                if c["key"] == self.answer:
                    return f"{c['key']}. {c['text']}"
        if self.type == "numeric" and lang() == "de":
            # deutsches Dezimalkomma: 2.5 -> 2,5 ; mehrere Zahlen mit Semikolon
            parts = [p.strip() for p in self.answer.split(",")]
            return "; ".join(p.replace(".", ",") for p in parts)
        return self.answer


def _topic_from(raw: dict[str, Any], pack: str, order: int, owner: str = "", path_id: str = "") -> Topic:
    return Topic(
        id=raw["id"], pack=pack, subject=raw.get("subject", "math"), name_=raw["name"],
        grade=int(raw.get("grade") or 0), term=str(raw.get("term", "")), unit_=raw.get("unit", ""),
        domain_=raw.get("domain", ""), kind=raw.get("kind", ""), summary_=raw.get("summary", ""),
        goals_=raw.get("goals", []), order=order, owner=owner, path_id=path_id,
        diagnostic=raw.get("diagnostic"), standards=list(raw.get("standards", [])),
        links=[{"id": x["id"], "reason": str(x.get("reason", ""))} for x in raw.get("links", []) if x.get("id")],
    )


def _question_from(q: dict[str, Any]) -> Question:
    return Question(
        id=q["id"], topic=q["topic"], level=int(q.get("level", 2)), type=q.get("type", "short"),
        prompt_=q.get("prompt", ""), answer_=q.get("answer", ""), explanation_=q.get("explanation", ""),
        choices_=list(q.get("choices", [])), accept_=q.get("accept", []),
        unordered=bool(q.get("unordered")), percent=bool(q.get("percent")), figure=q.get("figure", ""),
        hide_choice_text=bool(q.get("hideChoiceText")),
    )


class ContentStore:
    """Alle geladenen Pakete und KI-Lernpfade als ein Graph."""

    def __init__(self, packs_dir: Path | str, commercial: bool) -> None:
        # Mehrere Verzeichnisse mit os.pathsep trennen (Windows ";", sonst ":"), z. B. content/packs und editions/cn/packs
        self.packs_dirs = [Path(x) for x in str(packs_dir).split(os.pathsep) if x.strip()]
        self.packs_dir = self.packs_dirs[0] if self.packs_dirs else Path(packs_dir)
        self.commercial = commercial
        self.packs: dict[str, Pack] = {}
        self.blocked: list[dict[str, Any]] = []
        self.topics: dict[str, Topic] = {}
        self.questions: dict[str, Question] = {}
        self.by_topic: dict[str, list[Question]] = defaultdict(list)
        self.prereqs: dict[str, list[tuple[str, str]]] = defaultdict(list)     # Thema -> [(Voraussetzung, Stärke)]
        self.dependents: dict[str, list[tuple[str, str]]] = defaultdict(list)  # Thema -> [(Folgethema, Stärke)]
        self.paths: dict[str, list[str]] = {}                                  # Lernpfad -> Themen-IDs
        self._anc: dict[str, frozenset[str]] = {}
        self._desc: dict[str, frozenset[str]] = {}
        self.load()

    # ------------------------------------------------------------------ Laden
    def load(self) -> None:
        dirs = []
        for base in self.packs_dirs:
            if not base.exists():
                log.warning("Inhaltsverzeichnis fehlt: %s", base)
                continue
            dirs += sorted(p for p in base.iterdir() if (p / "pack.json").exists())
        enabled = {x.strip() for x in os.environ.get("LERNSELF_PACKS", "").split(",") if x.strip()}
        metas = []
        for d in dirs:
            try:
                meta = json.loads((d / "pack.json").read_text(encoding="utf-8"))
            except Exception:
                log.exception("pack.json nicht lesbar: %s", d)
                continue
            if enabled and meta.get("id") not in enabled:
                continue
            metas.append((bool(meta.get("fallback")), d, meta))
        # Zuerst die richtigen Pakete; Beispielpakete (fallback=true) nur für Fächer ohne anderes Paket
        for fallback, d, meta in sorted(metas, key=lambda x: x[0]):
            if fallback:
                covered = {t.subject for t in self.topics.values()}
                if all(s["id"] in covered for s in meta.get("subjects", [])):
                    continue
            try:
                self._load_pack(d)
            except LicenseBlocked as e:
                log.warning("%s", e)
            except Exception:  # ein kaputtes Paket soll die anderen nicht verhindern
                log.exception("Paket konnte nicht geladen werden: %s", d)
        self._check_acyclic()
        log.info("Pakete %s; %d Themen, %d Aufgaben", list(self.packs), len(self.topics), len(self.questions))

    def _load_pack(self, d: Path) -> None:
        meta = json.loads((d / "pack.json").read_text(encoding="utf-8"))
        pack = Pack(id=meta["id"], name=meta.get("name", meta["id"]), version=str(meta.get("version", "")),
                    license=meta.get("license", {}), subjects=meta.get("subjects", []),
                    review_status=meta.get("review_status", "unknown"), path=d)
        if self.commercial and not pack.commercial:
            self.blocked.append({"id": pack.id, "name": loc(pack.name), "license": pack.license.get("spdx"),
                                 "reason": "noncommercial"})
            raise LicenseBlocked(f"Paket {pack.id} übersprungen: Lizenz {pack.license.get('spdx')} erlaubt keine kommerzielle Nutzung")
        if pack.id in self.packs:
            raise ValueError(f"Doppelte Paket-ID: {pack.id}")

        topics = json.loads((d / "topics.json").read_text(encoding="utf-8"))
        new_ids = set()
        base = len(self.packs) * 1_000_000
        for i, t in enumerate(topics):
            if t["id"] in self.topics:
                raise ValueError(f"Themen-ID doppelt: {t['id']} (Paket {pack.id})")
            self.topics[t["id"]] = _topic_from(t, pack.id, base + int(t.get("order", i)))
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
            item = _question_from(q)
            self.questions[item.id] = item
            self.by_topic[item.topic].append(item)
        for lst in self.prereqs.values():
            lst.sort(key=lambda x: (x[1] != "hard", self.topics[x[0]].order))
        self.packs[pack.id] = pack

    def _check_acyclic(self, prereqs: Optional[dict[str, list[tuple[str, str]]]] = None,
                       nodes: Optional[Iterable[str]] = None) -> None:
        prereqs = self.prereqs if prereqs is None else prereqs
        state: dict[str, int] = {}

        def visit(n: str) -> None:
            stack = [(n, iter(prereqs.get(n, [])))]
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
                    raise ValueError(f"Zyklus im Voraussetzungsgraphen: {node} -> {p}")
                if p not in state:
                    state[p] = 1
                    stack.append((p, iter(prereqs.get(p, []))))

        for tid in (nodes if nodes is not None else self.topics):
            if tid not in state:
                visit(tid)

    # ------------------------------------------------------------------ KI-Lernpfade
    def add_path(self, path_id: str, owner: str, topics: list[dict[str, Any]], edges: list[dict[str, Any]],
                 questions: list[dict[str, Any]]) -> None:
        """Lernpfad in den Graphen aufnehmen (ersetzt einen gleichnamigen)."""
        if path_id in self.paths:
            self.remove_path(path_id)
        new_topics = dict(self.topics)
        ids = []
        base = 900_000_000 + len(self.paths) * 1000
        for i, t in enumerate(topics):
            if t["id"] in new_topics:
                raise ValueError(f"Themen-ID doppelt: {t['id']}")
            new_topics[t["id"]] = _topic_from(t, f"path:{path_id}", base + int(t.get("order", i)), owner, path_id)
            ids.append(t["id"])
        idset = set(ids)
        new_prereqs = defaultdict(list, {k: list(v) for k, v in self.prereqs.items()})
        new_dependents = defaultdict(list, {k: list(v) for k, v in self.dependents.items()})
        for e in edges:
            a, b = e["from"], e["to"]
            if a not in idset or b not in idset or a == b:
                continue
            s = "soft" if e.get("strength") == "soft" else "hard"
            new_prereqs[b].append((a, s))
            new_dependents[a].append((b, s))
        for tid in ids:
            new_prereqs[tid].sort(key=lambda x: (x[1] != "hard", new_topics[x[0]].order))
        self._check_acyclic(new_prereqs, ids)
        new_questions = dict(self.questions)
        new_by_topic = defaultdict(list, {k: list(v) for k, v in self.by_topic.items()})
        for q in questions:
            if q.get("topic") not in idset:
                continue
            item = _question_from(q)
            new_questions[item.id] = item
            new_by_topic[item.topic].append(item)
        new_paths = dict(self.paths)
        new_paths[path_id] = ids
        # Reihenfolge: zuerst Fragen und Kanten, zuletzt Themen; Leser fangen bei Themen an
        self.questions, self.by_topic = new_questions, new_by_topic
        self.prereqs, self.dependents = new_prereqs, new_dependents
        self.topics = new_topics
        self.paths = new_paths
        self._anc, self._desc = {}, {}

    def remove_path(self, path_id: str) -> None:
        ids = set(self.paths.get(path_id, []))
        if not ids:
            return
        new_paths = {k: v for k, v in self.paths.items() if k != path_id}
        self.topics = {k: v for k, v in self.topics.items() if k not in ids}
        self.questions = {k: v for k, v in self.questions.items() if v.topic not in ids}
        self.by_topic = defaultdict(list, {k: v for k, v in self.by_topic.items() if k not in ids})
        self.prereqs = defaultdict(list, {k: [x for x in v if x[0] not in ids]
                                          for k, v in self.prereqs.items() if k not in ids})
        self.dependents = defaultdict(list, {k: [x for x in v if x[0] not in ids]
                                             for k, v in self.dependents.items() if k not in ids})
        self.paths = new_paths
        self._anc, self._desc = {}, {}

    def visible(self, tid: str, viewer: Optional[str]) -> bool:
        t = self.topics.get(tid)
        return bool(t) and (not t.owner or t.owner == viewer)

    # ------------------------------------------------------------------ Graphabfragen
    def ancestors(self, tid: str) -> frozenset[str]:
        cache = self._anc
        if tid in cache:
            return cache[tid]
        prereqs = self.prereqs
        out: set[str] = set()
        stack = [p for p, _ in prereqs.get(tid, [])]
        while stack:
            p = stack.pop()
            if p in out:
                continue
            out.add(p)
            stack.extend(x for x, _ in prereqs.get(p, []))
        cache[tid] = frozenset(out)
        return cache[tid]

    def descendants(self, tid: str) -> frozenset[str]:
        cache = self._desc
        if tid in cache:
            return cache[tid]
        dependents = self.dependents
        out: set[str] = set()
        stack = [d for d, _ in dependents.get(tid, [])]
        while stack:
            d = stack.pop()
            if d in out:
                continue
            out.add(d)
            stack.extend(x for x, _ in dependents.get(d, []))
        cache[tid] = frozenset(out)
        return cache[tid]

    def ancestors_within(self, tids: Iterable[str], depth: int) -> set[str]:
        """Voraussetzungen höchstens depth Schritte vom Ziel entfernt."""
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
        """Voraussetzungen zuerst; innerhalb einer Ebene nach Klasse, Halbjahr, Dateireihenfolge."""
        s = {i for i in ids if i in self.topics}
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
        return (t.grade, 1 if t.term in ("下", "2") else 0, t.order)

    def testable(self, tid: str) -> bool:
        return bool(self.by_topic.get(tid))

    # ------------------------------------------------------------------ Verzeichnis
    def subjects(self) -> list[dict[str, Any]]:
        """Fächer der allgemeinen Pakete (ohne KI-Lernpfade)."""
        names: dict[str, Any] = {}
        for p in self.packs.values():
            for s in p.subjects:
                names.setdefault(s["id"], s.get("name"))
        grades: dict[str, set[int]] = defaultdict(set)
        counts: dict[str, int] = defaultdict(int)
        for t in self.topics.values():
            if t.owner:
                continue
            grades[t.subject].add(t.grade)
            counts[t.subject] += 1
        ordered = sorted(names, key=lambda s: SUBJECT_ORDER.index(s) if s in SUBJECT_ORDER else 99)
        return [{"id": s, "name": subject_name(s, names[s]), "topicCount": counts[s],
                 "grades": [{"grade": g, "label": grade_label(g)} for g in sorted(grades[s])]}
                for s in ordered if counts[s]]

    def volumes(self, subject: str, grade: int) -> list[dict[str, Any]]:
        """Einheiten eines Fachs in einer Klasse (Lehrbuchreihenfolge), jeweils mit Themen-IDs."""
        units: dict[str, list[Topic]] = defaultdict(list)
        for t in self.topics.values():
            if t.subject == subject and t.grade == grade and not t.owner:
                units[t.unit].append(t)
        out = []
        for unit, ts in units.items():
            ts.sort(key=lambda t: t.order)
            out.append({"unit": unit, "term": ts[0].term, "order": ts[0].order,
                        "topics": [t.id for t in ts]})
        out.sort(key=lambda u: (1 if u["term"] in ("下", "2") else 0, u["order"]))
        return out

    def path_units(self, path_id: str) -> list[dict[str, Any]]:
        units: dict[str, list[Topic]] = defaultdict(list)
        for tid in self.paths.get(path_id, []):
            t = self.topics.get(tid)
            if t:
                units[t.unit].append(t)
        out = []
        for unit, ts in units.items():
            ts.sort(key=lambda t: t.order)
            out.append({"unit": unit, "term": "", "order": ts[0].order, "topics": [t.id for t in ts]})
        out.sort(key=lambda u: u["order"])
        return out

    def search(self, text: str, subject: Optional[str] = None, limit: int = 10,
               viewer: Optional[str] = None) -> list[Topic]:
        text = text.strip().lower()
        if not text:
            return []
        hits = []
        for t in self.topics.values():
            if t.owner and t.owner != viewer:
                continue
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
                               "gradeLabel": grade_label(self.topics[p].grade)}
                              for p, s in self.prereqs.get(tid, []) if p in self.topics]
        d["next"] = [{"id": x, "name": self.topics[x].name, "strength": s}
                     for x, s in self.dependents.get(tid, []) if x in self.topics][:12]
        d["questionCount"] = len(self.by_topic.get(tid, []))
        d["pack"] = t.pack
        return d
