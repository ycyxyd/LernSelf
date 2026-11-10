"""每日背单词：词库包、间隔复习、每日任务。

词库包放在 content/vocab/<id>/，每个包有 pack.json（许可、词书列表）和 words.json（词条）。
复习间隔按天计：答对一次往后挪一级（1、2、4、7、15、30、60、120 天），答错回到第 0 级、明天再来。
连续答对到第 5 级（间隔 15 天）算掌握。
"""
from __future__ import annotations

import json
import logging
import random
import re
import time
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path
from typing import Any, Optional

from .i18n import lang, loc

log = logging.getLogger("lernself.vocab")

# Einstellungen der alten chinesischen Wortlisten (ECDICT 小学/中考/高考), falls pack.json sie nicht nennt
_LEGACY_BOOKS = {
    "primary": {"grades": (1, 6), "new_task": "choice", "spell_from": 3},
    "zk": {"grades": (7, 9)},
    "gk": {"grades": (10, 16)},
}

INTERVALS = [0, 1, 2, 4, 7, 15, 30, 60, 120]
MASTERED_STEP = 5
RESULTS = ("again", "hard", "good")
DAY = 86400


def day_start(ts: Optional[float] = None) -> float:
    d = date.fromtimestamp(ts if ts is not None else time.time())
    return time.mktime(d.timetuple())


_SPLIT = re.compile(r"\s*[；;]\s*")

FORM_LABELS = {
    "pl": {"de": "Plural", "en": "plural", "zh": "复数"},
    "past": {"de": "Simple Past", "en": "past", "zh": "过去式"},
    "pp": {"de": "Partizip", "en": "past participle", "zh": "过去分词"},
    "ing": {"de": "ing-Form", "en": "-ing form", "zh": "现在分词"},
    "3sg": {"de": "3. Person", "en": "3rd person", "zh": "第三人称单数"},
    "comp": {"de": "Komparativ", "en": "comparative", "zh": "比较级"},
    "sup": {"de": "Superlativ", "en": "superlative", "zh": "最高级"},
}
_LEGACY_FORMS = {"复数": "pl", "过去式": "past", "过去分词": "pp", "现在分词": "ing", "第三人称单数": "3sg",
                 "比较级": "comp", "最高级": "sup"}


@dataclass
class Word:
    id: str
    word: str
    phonetic: str
    senses_: Any                 # [[Wortart, Bedeutungen]] oder {"de": [...], "zh": [...]}
    forms: dict[str, str]
    books: list[str]
    rank: int
    pack: str
    gloss_lang: str = "zh"      # Sprache, wenn senses_ eine einfache Liste ist

    @property
    def senses(self) -> list[list[str]]:
        if isinstance(self.senses_, dict):
            v = loc(self.senses_, fallback=["de"])
            return v or []
        return self.senses_

    @property
    def gloss(self) -> str:
        """Kurze Bedeutung für Auswahlaufgaben: die ersten zwei Bedeutungen der ersten Wortart."""
        senses = self.senses
        if not senses:
            return ""
        pos, text = senses[0]
        sep = "；" if _gloss_lang(self) == "zh" else "; "
        short = sep.join(_SPLIT.split(text)[:2])
        return f"{pos} {short}".strip()

    @property
    def pos(self) -> str:
        senses = self.senses
        return senses[0][0] if senses else ""

    def public(self) -> dict[str, Any]:
        forms = []
        for k, v in self.forms.items():
            code = _LEGACY_FORMS.get(k, k)
            forms.append({"label": loc(FORM_LABELS.get(code, {"de": k})), "value": v})
        return {
            "id": self.id, "word": self.word, "phonetic": self.phonetic,
            "senses": [{"pos": p, "text": t} for p, t in self.senses],
            "forms": forms, "gloss": self.gloss,
        }


def _gloss_lang(w: Word) -> str:
    if isinstance(w.senses_, dict):
        cur = lang()
        if cur in w.senses_ and w.senses_[cur]:
            return cur
        return "de" if "de" in w.senses_ else next(iter(w.senses_), "de")
    return w.gloss_lang


@dataclass
class VocabState:
    word: str
    step: int = 0
    due: float = 0
    reps: int = 0
    lapses: int = 0
    correct: int = 0
    wrong: int = 0
    first_at: float = 0
    last_at: float = 0

    @property
    def mastered(self) -> bool:
        return self.step >= MASTERED_STEP

    def public(self) -> dict[str, Any]:
        return {"step": self.step, "due": self.due, "reps": self.reps, "lapses": self.lapses,
                "mastered": self.mastered, "lastAt": self.last_at}


def apply_result(st: Optional[VocabState], word_id: str, result: str, now: Optional[float] = None) -> VocabState:
    """记一次复习结果。again：不会；hard：会但吃力（想了很久、用了提示）；good：会。"""
    if result not in RESULTS:
        raise ValueError(result)
    now = time.time() if now is None else now
    st = st or VocabState(word=word_id, first_at=now)
    if not st.first_at:
        st.first_at = now
    today = day_start(now)
    if result == "again":
        st.step = 0
        st.lapses += 1 if st.reps else 0
        st.wrong += 1
        st.due = today + DAY
    else:
        if result == "good":
            st.step = min(st.step + 1, len(INTERVALS) - 1)
        else:
            st.step = max(st.step, 1)
        st.correct += 1
        st.due = today + INTERVALS[st.step] * DAY
    st.reps += 1
    st.last_at = now
    return st


@dataclass
class Book:
    id: str
    name: Any
    level: Any
    description: Any
    pack: str
    words: list[str] = field(default_factory=list)
    grades: tuple[int, int] = (0, 0)       # für welche Klassen die Liste gedacht ist (Standardauswahl)
    new_task: str = "spell"                 # zweite Aufgabe bei neuen Wörtern: choice | spell
    spell_from: int = 2                     # ab dieser Wiederholungsstufe Schreiben statt Auswählen
    voice: str = "en-GB"

    def public(self) -> dict[str, Any]:
        return {"id": self.id, "name": loc(self.name), "level": loc(self.level),
                "description": loc(self.description), "count": len(self.words), "pack": self.pack,
                "voice": self.voice}


class VocabStore:
    def __init__(self, root: Path, commercial: bool) -> None:
        self.words: dict[str, Word] = {}
        self.books: dict[str, Book] = {}
        self.packs: dict[str, dict[str, Any]] = {}
        self.blocked: list[dict[str, Any]] = []
        root = Path(root)
        if not root.exists():
            log.warning("没有找到词库目录 %s，背单词功能不可用", root)
            return
        for pdir in sorted(p for p in root.iterdir() if (p / "pack.json").exists()):
            meta = json.loads((pdir / "pack.json").read_text(encoding="utf-8"))
            lic = meta.get("license", {})
            if commercial and not lic.get("commercial"):
                self.blocked.append({"id": meta["id"], "name": meta["name"], "license": lic.get("spdx")})
                log.warning("商用模式：跳过词库 %s（%s）", meta["id"], lic.get("spdx"))
                continue
            self.packs[meta["id"]] = meta
            legacy = _LEGACY_BOOKS
            for b in meta.get("books", []):
                d = legacy.get(b["id"], {})
                grades = tuple(b.get("grades") or d.get("grades") or (0, 0))
                self.books[b["id"]] = Book(
                    b["id"], b["name"], b.get("level", ""), b.get("description", ""), meta["id"],
                    grades=(int(grades[0]), int(grades[1])), new_task=b.get("new_task", d.get("new_task", "spell")),
                    spell_from=int(b.get("spell_from", d.get("spell_from", 2))),
                    voice=b.get("voice", meta.get("voice", "en-GB")))
            gl = meta.get("gloss_lang", "zh")
            for e in json.loads((pdir / "words.json").read_text(encoding="utf-8")):
                if e["id"] in self.words:
                    continue
                w = Word(e["id"], e["w"], e.get("ph", ""), e["s"], e.get("f", {}), e.get("b", []),
                         e.get("r", 10 ** 7), meta["id"], gloss_lang=gl)
                self.words[w.id] = w
            for w in sorted((w for w in self.words.values() if w.pack == meta["id"]), key=lambda w: (w.rank, w.id)):
                for bid in w.books:
                    if bid in self.books:
                        self.books[bid].words.append(w.id)

    @property
    def available(self) -> bool:
        return bool(self.books)

    def default_book(self, grade: int) -> Optional[str]:
        fitting = [b for b in self.books.values() if b.grades[0] <= grade <= b.grades[1]]
        if fitting:
            return fitting[0].id
        below = sorted((b for b in self.books.values() if b.grades[1] and b.grades[1] < grade),
                       key=lambda b: -b.grades[1])
        if below:
            return below[0].id
        return next(iter(self.books), None)

    def book_for(self, child: dict[str, Any]) -> Optional[Book]:
        bid = child["settings"].get("vocabBook")
        if bid not in self.books:
            bid = self.default_book(child["grade"])
        return self.books.get(bid) if bid else None

    def packs_public(self) -> list[dict[str, Any]]:
        return [{"id": p["id"], "name": loc(p["name"]), "version": p.get("version", ""),
                 "license": {k: loc(v) for k, v in p.get("license", {}).items()},
                 "review_status": p.get("review_status", "")} for p in self.packs.values()]

    # ------------------------------------------------------------------ 每日任务
    def tasks_for(self, kind: str, step: int, book: Book) -> list[str]:
        if kind == "new":
            return ["card", "choice"] if book.new_task == "choice" else ["card", "spell"]
        return ["spell"] if step >= book.spell_from else ["choice"]

    def choices(self, w: Word, book: Book, rng: random.Random) -> list[str]:
        pool = [self.words[x] for x in book.words if x != w.id]
        same = [x for x in pool if x.pos == w.pos]
        picks: list[str] = []
        for cand in rng.sample(same, min(len(same), 30)) + rng.sample(pool, min(len(pool), 30)):
            g = cand.gloss
            if g and g != w.gloss and g not in picks and not (set(_SPLIT.split(g)) & set(_SPLIT.split(w.gloss))):
                picks.append(g)
            if len(picks) == 3:
                break
        opts = picks + [w.gloss]
        rng.shuffle(opts)
        return opts

    def build_session(self, book: Book, states: dict[str, VocabState], daily_new: int, review_cap: int = 60,
                      now: Optional[float] = None, seed: Optional[str] = None) -> dict[str, Any]:
        now = time.time() if now is None else now
        today = day_start(now)
        rng = random.Random(seed or f"{today}")
        due = sorted((s for s in states.values() if s.word in self.words and s.due < today + DAY
                      and s.last_at < today), key=lambda s: (s.due, s.step))[:review_cap]
        new_today = sum(1 for s in states.values() if s.first_at >= today)
        new_left = max(0, daily_new - new_today)
        new_ids = [wid for wid in book.words if wid not in states][:new_left]
        items = []
        for s in due:
            w = self.words[s.word]
            item = {"word": w.public(), "kind": "review", "step": s.step,
                    "tasks": self.tasks_for("review", s.step, book)}
            if "choice" in item["tasks"]:
                item["choices"] = self.choices(w, book, rng)
            items.append(item)
        for wid in new_ids:
            w = self.words[wid]
            item = {"word": w.public(), "kind": "new", "step": 0, "tasks": self.tasks_for("new", 0, book)}
            if "choice" in item["tasks"]:
                item["choices"] = self.choices(w, book, rng)
            items.append(item)
        return {"book": book.public(), "items": items, "newCount": len(new_ids), "reviewCount": len(due)}

    def overview(self, book: Optional[Book], states: dict[str, VocabState], daily_new: int,
                 now: Optional[float] = None) -> dict[str, Any]:
        now = time.time() if now is None else now
        today = day_start(now)
        known = [s for s in states.values() if s.word in self.words]
        due = [s for s in known if s.due < today + DAY and s.last_at < today]
        new_today = sum(1 for s in known if s.first_at >= today)
        reviewed_today = sum(1 for s in known if s.last_at >= today and s.first_at < today)
        wrong = sorted((s for s in known if s.wrong > 0 and not s.mastered), key=lambda s: -s.last_at)
        book_ids = set(book.words) if book else set()
        in_book = sum(1 for s in known if s.word in book_ids)
        return {
            "available": self.available,
            "book": book.public() if book else None,
            "books": [b.public() for b in self.books.values()],
            "dailyNew": daily_new,
            "today": {"newDone": new_today, "newLeft": max(0, daily_new - new_today) if book else 0,
                      "dueLeft": len(due), "reviewedToday": reviewed_today},
            "totals": {"learned": len(known), "mastered": sum(1 for s in known if s.mastered),
                       "wrong": len(wrong), "inBook": in_book},
            "recentWrong": [self.words[s.word].public() | {"wrong": s.wrong} for s in wrong[:8]],
        }
