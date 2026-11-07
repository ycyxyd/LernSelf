"""每日背单词：词库包、间隔复习、每日任务。

词库包放在 content/vocab/<id>/，每个包有 pack.json（许可、词书列表）和 words.json（词条）。
复习间隔按天计：答对一次往后挪一级（1、2、4、7、15、30、60、120 天），答错回到第 0 级、明天再来。
连续答对到第 5 级（间隔 15 天）算掌握。
"""
from __future__ import annotations

import json
import logging
import random
import time
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path
from typing import Any, Optional

log = logging.getLogger("lernself.vocab")

INTERVALS = [0, 1, 2, 4, 7, 15, 30, 60, 120]
MASTERED_STEP = 5
RESULTS = ("again", "hard", "good")
DAY = 86400


def day_start(ts: Optional[float] = None) -> float:
    d = date.fromtimestamp(ts if ts is not None else time.time())
    return time.mktime(d.timetuple())


@dataclass
class Word:
    id: str
    word: str
    phonetic: str
    senses: list[list[str]]
    forms: dict[str, str]
    books: list[str]
    rank: int
    pack: str

    @property
    def gloss(self) -> str:
        """选择题用的短释义：第一个词性的前两个义项。"""
        pos, text = self.senses[0]
        short = "；".join(text.split("；")[:2])
        return f"{pos} {short}".strip()

    @property
    def pos(self) -> str:
        return self.senses[0][0]

    def public(self) -> dict[str, Any]:
        return {
            "id": self.id, "word": self.word, "phonetic": self.phonetic,
            "senses": [{"pos": p, "text": t} for p, t in self.senses],
            "forms": [{"label": k, "value": v} for k, v in self.forms.items()],
            "gloss": self.gloss,
        }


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
    name: str
    level: str
    description: str
    pack: str
    words: list[str] = field(default_factory=list)

    def public(self) -> dict[str, Any]:
        return {"id": self.id, "name": self.name, "level": self.level, "description": self.description,
                "count": len(self.words), "pack": self.pack}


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
            for b in meta.get("books", []):
                self.books[b["id"]] = Book(b["id"], b["name"], b.get("level", ""), b.get("description", ""),
                                           meta["id"])
            for e in json.loads((pdir / "words.json").read_text(encoding="utf-8")):
                if e["id"] in self.words:
                    continue
                w = Word(e["id"], e["w"], e.get("ph", ""), e["s"], e.get("f", {}), e.get("b", []),
                         e.get("r", 10 ** 7), meta["id"])
                self.words[w.id] = w
            for w in sorted((w for w in self.words.values() if w.pack == meta["id"]), key=lambda w: (w.rank, w.id)):
                for bid in w.books:
                    if bid in self.books:
                        self.books[bid].words.append(w.id)

    @property
    def available(self) -> bool:
        return bool(self.books)

    def default_book(self, grade: int) -> Optional[str]:
        prefer = "primary" if grade <= 6 else "zk" if grade <= 9 else "gk"
        if prefer in self.books:
            return prefer
        return next(iter(self.books), None)

    def book_for(self, child: dict[str, Any]) -> Optional[Book]:
        bid = child["settings"].get("vocabBook")
        if bid not in self.books:
            bid = self.default_book(child["grade"])
        return self.books.get(bid) if bid else None

    def packs_public(self) -> list[dict[str, Any]]:
        return [{"id": p["id"], "name": p["name"], "version": p.get("version", ""), "license": p.get("license", {}),
                 "review_status": p.get("review_status", "")} for p in self.packs.values()]

    # ------------------------------------------------------------------ 每日任务
    def tasks_for(self, kind: str, step: int, book: Book) -> list[str]:
        spell_from = 3 if book.id == "primary" else 2
        if kind == "new":
            return ["card", "choice"] if book.id == "primary" else ["card", "spell"]
        return ["spell"] if step >= spell_from else ["choice"]

    def choices(self, w: Word, book: Book, rng: random.Random) -> list[str]:
        pool = [self.words[x] for x in book.words if x != w.id]
        same = [x for x in pool if x.pos == w.pos]
        picks: list[str] = []
        for cand in rng.sample(same, min(len(same), 30)) + rng.sample(pool, min(len(pool), 30)):
            g = cand.gloss
            if g != w.gloss and g not in picks and not (set(g.split("；")) & set(w.gloss.split("；"))):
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
