"""SQLite 持久化：家庭账号、孩子档案、掌握度、作答记录、诊断会话、AI 对话记录、背单词记录。

数据最小化：孩子只存昵称、头像编号、年级，以及家长可选填的联邦州和学校类型，不存真实姓名、具体学校、生日。
"""
from __future__ import annotations

import json
import sqlite3
import threading
import time
import uuid
from pathlib import Path
from typing import Any, Iterable, Optional

from .mastery import TopicState
from .vocab import VocabState

SCHEMA = """
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS families (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    pw_hash TEXT NOT NULL,
    pin_hash TEXT,
    consent_at REAL NOT NULL,
    created_at REAL NOT NULL,
    settings TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS children (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    nickname TEXT NOT NULL,
    avatar INTEGER NOT NULL DEFAULT 0,
    grade INTEGER NOT NULL,
    created_at REAL NOT NULL,
    settings TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS mastery (
    child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    topic_id TEXT NOT NULL,
    p REAL NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    correct INTEGER NOT NULL DEFAULT 0,
    last_at REAL NOT NULL DEFAULT 0,
    review_step INTEGER NOT NULL DEFAULT -1,
    next_review REAL NOT NULL DEFAULT 0,
    source TEXT NOT NULL DEFAULT 'practice',
    PRIMARY KEY (child_id, topic_id)
);
CREATE TABLE IF NOT EXISTS attempts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    question_id TEXT NOT NULL,
    topic_id TEXT NOT NULL,
    correct INTEGER,
    answer TEXT NOT NULL DEFAULT '',
    context TEXT NOT NULL,
    created_at REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS attempts_child ON attempts(child_id, created_at);
CREATE TABLE IF NOT EXISTS diagnoses (
    id TEXT PRIMARY KEY,
    child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    subject TEXT NOT NULL,
    title TEXT NOT NULL,
    state TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0,
    created_at REAL NOT NULL,
    updated_at REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS diagnoses_child ON diagnoses(child_id, created_at);
CREATE TABLE IF NOT EXISTS tutor_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    topic_id TEXT,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    flagged INTEGER NOT NULL DEFAULT 0,
    created_at REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS tutor_child ON tutor_log(child_id, created_at);
CREATE TABLE IF NOT EXISTS vocab_state (
    child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    word_id TEXT NOT NULL,
    step INTEGER NOT NULL DEFAULT 0,
    due REAL NOT NULL DEFAULT 0,
    reps INTEGER NOT NULL DEFAULT 0,
    lapses INTEGER NOT NULL DEFAULT 0,
    correct INTEGER NOT NULL DEFAULT 0,
    wrong INTEGER NOT NULL DEFAULT 0,
    first_at REAL NOT NULL DEFAULT 0,
    last_at REAL NOT NULL DEFAULT 0,
    PRIMARY KEY (child_id, word_id)
);
CREATE TABLE IF NOT EXISTS vocab_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    word_id TEXT NOT NULL,
    result TEXT NOT NULL,
    mode TEXT NOT NULL,
    kind TEXT NOT NULL,
    created_at REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS vocab_log_child ON vocab_log(child_id, created_at);
CREATE TABLE IF NOT EXISTS paths (
    id TEXT PRIMARY KEY,
    child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    subject TEXT NOT NULL,
    grade INTEGER NOT NULL,
    lang TEXT NOT NULL,
    goal TEXT NOT NULL,
    spec TEXT NOT NULL DEFAULT '{}',
    title TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL,
    stage TEXT NOT NULL DEFAULT '',
    done INTEGER NOT NULL DEFAULT 0,
    total INTEGER NOT NULL DEFAULT 0,
    error TEXT NOT NULL DEFAULT '',
    data TEXT NOT NULL DEFAULT '',
    backend TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL DEFAULT 'child',
    created_at REAL NOT NULL,
    updated_at REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS paths_child ON paths(child_id, created_at);
CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    child_id TEXT REFERENCES children(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    ref TEXT NOT NULL DEFAULT '',
    reason TEXT NOT NULL DEFAULT '',
    excerpt TEXT NOT NULL DEFAULT '',
    lang TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open',
    created_at REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS reports_created ON reports(created_at);
CREATE TABLE IF NOT EXISTS reward_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    amount INTEGER NOT NULL,
    ref TEXT NOT NULL,
    created_at REAL NOT NULL,
    UNIQUE (child_id, kind, ref)
);
CREATE TABLE IF NOT EXISTS auth_tokens (
    token_hash TEXT PRIMARY KEY,
    family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    expires_at REAL NOT NULL,
    used_at REAL
);
CREATE TABLE IF NOT EXISTS medals (
    child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    medal_id TEXT NOT NULL,
    earned_at REAL NOT NULL,
    PRIMARY KEY (child_id, medal_id)
);
CREATE TABLE IF NOT EXISTS memberships (
    family_id TEXT PRIMARY KEY REFERENCES families(id) ON DELETE CASCADE,
    promo_code TEXT NOT NULL DEFAULT '',
    promo_until REAL NOT NULL DEFAULT 0,
    paid_until REAL NOT NULL DEFAULT 0,
    stripe_customer_id TEXT NOT NULL DEFAULT '',
    stripe_subscription_id TEXT NOT NULL DEFAULT '',
    stripe_status TEXT NOT NULL DEFAULT '',
    updated_at REAL NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS memberships_stripe_customer ON memberships(stripe_customer_id)
    WHERE stripe_customer_id <> '';
CREATE UNIQUE INDEX IF NOT EXISTS memberships_stripe_subscription ON memberships(stripe_subscription_id)
    WHERE stripe_subscription_id <> '';
CREATE TABLE IF NOT EXISTS payment_events (
    source TEXT NOT NULL,
    event_id TEXT NOT NULL,
    received_at REAL NOT NULL,
    PRIMARY KEY (source, event_id)
);
CREATE TABLE IF NOT EXISTS promo_codes (
    code TEXT PRIMARY KEY,
    expires_at REAL NOT NULL DEFAULT 0,
    max_redemptions INTEGER NOT NULL DEFAULT 1,
    redemptions INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    created_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS promo_redemptions (
    code TEXT NOT NULL REFERENCES promo_codes(code) ON DELETE CASCADE,
    family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    redeemed_at REAL NOT NULL,
    PRIMARY KEY (code, family_id)
);
CREATE INDEX IF NOT EXISTS promo_redemptions_family ON promo_redemptions(family_id);
"""

def _now() -> float:
    return time.time()


class Store:
    def __init__(self, path: Path) -> None:
        self.path = Path(path)
        self._lock = threading.RLock()
        self.db = sqlite3.connect(str(self.path), check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.db.executescript(SCHEMA)
        self._ensure_column("memberships", "store_paid_until", "REAL NOT NULL DEFAULT 0")
        self._ensure_column("memberships", "store_status", "TEXT NOT NULL DEFAULT ''")

    def close(self) -> None:
        self.db.close()

    def _ensure_column(self, table: str, column: str, ddl: str) -> None:
        cols = {r["name"] for r in self.db.execute(f"PRAGMA table_info({table})").fetchall()}
        if column not in cols:
            self.db.execute(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}")
            self.db.commit()

    def first_time_event(self, source: str, event_id: str) -> bool:
        """True genau beim ersten Mal. Wiederholte Zustellung desselben Ereignisses wird so erkannt."""
        try:
            self._exec("INSERT INTO payment_events (source, event_id, received_at) VALUES (?,?,?)", (source, event_id, _now()))
            return True
        except sqlite3.IntegrityError:
            return False

    def forget_event(self, source: str, event_id: str) -> None:
        self._exec("DELETE FROM payment_events WHERE source=? AND event_id=?", (source, event_id))

    def _exec(self, sql: str, args: Iterable[Any] = ()) -> sqlite3.Cursor:
        with self._lock:
            cur = self.db.execute(sql, tuple(args))
            self.db.commit()
            return cur

    def _one(self, sql: str, args: Iterable[Any] = ()) -> Optional[sqlite3.Row]:
        with self._lock:
            return self.db.execute(sql, tuple(args)).fetchone()

    def _all(self, sql: str, args: Iterable[Any] = ()) -> list[sqlite3.Row]:
        with self._lock:
            return self.db.execute(sql, tuple(args)).fetchall()

    # ------------------------------------------------------------------ 家庭
    def create_family(self, email: str, pw_hash: str) -> str:
        fid = uuid.uuid4().hex
        self._exec("INSERT INTO families (id, email, pw_hash, consent_at, created_at) VALUES (?,?,?,?,?)",
                   (fid, email.lower().strip(), pw_hash, _now(), _now()))
        return fid

    def family_by_email(self, email: str) -> Optional[sqlite3.Row]:
        return self._one("SELECT * FROM families WHERE email=?", (email.lower().strip(),))

    def family(self, fid: str) -> Optional[sqlite3.Row]:
        return self._one("SELECT * FROM families WHERE id=?", (fid,))

    def set_pin(self, fid: str, pin_hash: str) -> None:
        self._exec("UPDATE families SET pin_hash=? WHERE id=?", (pin_hash, fid))

    def family_settings(self, fid: str) -> dict[str, Any]:
        row = self.family(fid)
        return json.loads(row["settings"]) if row else {}

    def update_family_settings(self, fid: str, patch: dict[str, Any]) -> dict[str, Any]:
        cur = self.family_settings(fid)
        cur.update(patch)
        self._exec("UPDATE families SET settings=? WHERE id=?", (json.dumps(cur, ensure_ascii=False), fid))
        return cur

    # --------------------------------------------------------------- Einmal-Token (E-Mail-Bestätigung, Passwort zurücksetzen)
    def add_auth_token(self, token_hash: str, fid: str, kind: str, expires_at: float) -> None:
        # alte, unbenutzte Token derselben Art ersetzen: es gilt immer der zuletzt gesendete Link
        self._exec("DELETE FROM auth_tokens WHERE family_id=? AND kind=? AND used_at IS NULL", (fid, kind))
        self._exec("INSERT INTO auth_tokens (token_hash, family_id, kind, expires_at) VALUES (?,?,?,?)",
                   (token_hash, fid, kind, expires_at))

    def consume_auth_token(self, token_hash: str, kind: str) -> Optional[str]:
        """Gibt die Familien-ID zurück und markiert den Token als benutzt, genau einmal."""
        with self._lock:
            row = self.db.execute("SELECT family_id FROM auth_tokens WHERE token_hash=? AND kind=? AND used_at IS NULL AND expires_at>?",
                                  (token_hash, kind, _now())).fetchone()
            if not row:
                return None
            cur = self.db.execute("UPDATE auth_tokens SET used_at=? WHERE token_hash=? AND used_at IS NULL", (_now(), token_hash))
            self.db.commit()
            return row["family_id"] if cur.rowcount == 1 else None

    def set_password_hash(self, fid: str, pw_hash: str) -> None:
        self._exec("UPDATE families SET pw_hash=? WHERE id=?", (pw_hash, fid))

    def delete_family(self, fid: str) -> None:
        self._exec("DELETE FROM families WHERE id=?", (fid,))

    # --------------------------------------------------------------- 会员
    def membership(self, fid: str) -> dict[str, Any]:
        row = self._one("SELECT * FROM memberships WHERE family_id=?", (fid,))
        if not row:
            return {"familyId": fid, "promoCode": "", "promoUntil": 0.0, "paidUntil": 0.0,
                    "stripeCustomerId": "", "stripeSubscriptionId": "", "stripeStatus": "",
                    "storePaidUntil": 0.0, "storeStatus": ""}
        return {"familyId": row["family_id"], "promoCode": row["promo_code"], "promoUntil": row["promo_until"],
                "paidUntil": row["paid_until"], "stripeCustomerId": row["stripe_customer_id"],
                "stripeSubscriptionId": row["stripe_subscription_id"], "stripeStatus": row["stripe_status"],
                "storePaidUntil": row["store_paid_until"], "storeStatus": row["store_status"]}

    def upsert_membership(self, fid: str, **fields: Any) -> dict[str, Any]:
        current = self.membership(fid)
        current.update(fields)
        self._exec(
            "INSERT INTO memberships (family_id, promo_code, promo_until, paid_until, stripe_customer_id, "
            "stripe_subscription_id, stripe_status, store_paid_until, store_status, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?) "
            "ON CONFLICT(family_id) DO UPDATE SET promo_code=excluded.promo_code, promo_until=excluded.promo_until, "
            "paid_until=excluded.paid_until, stripe_customer_id=excluded.stripe_customer_id, "
            "stripe_subscription_id=excluded.stripe_subscription_id, stripe_status=excluded.stripe_status, "
            "store_paid_until=excluded.store_paid_until, store_status=excluded.store_status, "
            "updated_at=excluded.updated_at",
            (fid, current["promoCode"], current["promoUntil"], current["paidUntil"], current["stripeCustomerId"],
             current["stripeSubscriptionId"], current["stripeStatus"], current["storePaidUntil"], current["storeStatus"], _now()),
        )
        return self.membership(fid)

    def promo_code(self, code: str) -> Optional[sqlite3.Row]:
        return self._one("SELECT * FROM promo_codes WHERE code=?", (code.upper().strip(),))

    def create_promo_code(self, code: str, expires_at: float = 0, max_redemptions: int = 1) -> None:
        self._exec("INSERT INTO promo_codes (code, expires_at, max_redemptions, created_at) VALUES (?,?,?,?)",
                   (code.upper().strip(), expires_at, max_redemptions, _now()))

    def redeem_promo(self, fid: str, code: str, until: float) -> str:
        code = code.upper().strip()
        with self._lock:
            self.db.execute("BEGIN IMMEDIATE")
            row = self.db.execute("SELECT * FROM promo_codes WHERE code=?", (code,)).fetchone()
            now = _now()
            if not row or not row["active"] or (row["expires_at"] and row["expires_at"] <= now):
                self.db.rollback()
                return "invalid"
            if self.db.execute("SELECT 1 FROM promo_redemptions WHERE code=? AND family_id=?", (code, fid)).fetchone():
                self.db.rollback()
                return "already"
            if row["max_redemptions"] > 0 and row["redemptions"] >= row["max_redemptions"]:
                self.db.rollback()
                return "full"
            self.db.execute("INSERT INTO promo_redemptions (code, family_id, redeemed_at) VALUES (?,?,?)",
                            (code, fid, now))
            self.db.execute("UPDATE promo_codes SET redemptions=redemptions+1 WHERE code=?", (code,))
            self.db.execute("""INSERT INTO memberships (family_id, promo_code, promo_until, updated_at)
                              VALUES (?,?,?,?) ON CONFLICT(family_id) DO UPDATE SET promo_code=excluded.promo_code,
                              promo_until=excluded.promo_until, updated_at=excluded.updated_at""",
                            (fid, code, until, now))
            self.db.commit()
            return "applied"

    def promo_redemption(self, fid: str, code: str) -> Optional[sqlite3.Row]:
        return self._one("SELECT * FROM promo_redemptions WHERE family_id=? AND code=?", (fid, code.upper().strip()))

    def family_by_stripe_customer(self, customer_id: str) -> Optional[sqlite3.Row]:
        return self._one("SELECT f.* FROM families f JOIN memberships m ON m.family_id=f.id WHERE m.stripe_customer_id=?",
                         (customer_id,))

    def family_by_stripe_subscription(self, subscription_id: str) -> Optional[sqlite3.Row]:
        return self._one("SELECT f.* FROM families f JOIN memberships m ON m.family_id=f.id WHERE m.stripe_subscription_id=?",
                         (subscription_id,))

    # ------------------------------------------------------------------ 孩子
    def add_child(self, fid: str, nickname: str, avatar: int, grade: int, settings: dict[str, Any]) -> str:
        cid = uuid.uuid4().hex
        self._exec("INSERT INTO children (id, family_id, nickname, avatar, grade, created_at, settings) "
                   "VALUES (?,?,?,?,?,?,?)",
                   (cid, fid, nickname, avatar, grade, _now(), json.dumps(settings, ensure_ascii=False)))
        return cid

    def children(self, fid: str) -> list[dict[str, Any]]:
        return [self._child_dict(r) for r in
                self._all("SELECT * FROM children WHERE family_id=? ORDER BY created_at", (fid,))]

    def child(self, cid: str) -> Optional[dict[str, Any]]:
        r = self._one("SELECT * FROM children WHERE id=?", (cid,))
        return self._child_dict(r) if r else None

    def update_child(self, cid: str, **fields: Any) -> None:
        allowed = {"nickname", "avatar", "grade"}
        sets = {k: v for k, v in fields.items() if k in allowed and v is not None}
        if "settings" in fields and fields["settings"] is not None:
            cur = (self.child(cid) or {}).get("settings", {})
            cur.update(fields["settings"])
            sets["settings"] = json.dumps(cur, ensure_ascii=False)
        if not sets:
            return
        cols = ", ".join(f"{k}=?" for k in sets)
        self._exec(f"UPDATE children SET {cols} WHERE id=?", (*sets.values(), cid))

    def delete_child(self, cid: str) -> None:
        self._exec("DELETE FROM children WHERE id=?", (cid,))

    @staticmethod
    def _child_dict(r: sqlite3.Row) -> dict[str, Any]:
        return {"id": r["id"], "familyId": r["family_id"], "nickname": r["nickname"], "avatar": r["avatar"],
                "grade": r["grade"], "createdAt": r["created_at"], "settings": json.loads(r["settings"])}

    # ------------------------------------------------------------------ 掌握度
    def states(self, cid: str, topic_ids: Optional[Iterable[str]] = None) -> dict[str, TopicState]:
        rows = self._all("SELECT * FROM mastery WHERE child_id=?", (cid,))
        wanted = set(topic_ids) if topic_ids is not None else None
        out = {}
        for r in rows:
            if wanted is not None and r["topic_id"] not in wanted:
                continue
            out[r["topic_id"]] = TopicState(topic=r["topic_id"], p=r["p"], attempts=r["attempts"],
                                            correct=r["correct"], last_at=r["last_at"],
                                            review_step=r["review_step"], next_review=r["next_review"],
                                            source=r["source"])
        return out

    def save_state(self, cid: str, s: TopicState) -> None:
        self._exec(
            "INSERT INTO mastery (child_id, topic_id, p, attempts, correct, last_at, review_step, next_review, source) "
            "VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(child_id, topic_id) DO UPDATE SET "
            "p=excluded.p, attempts=excluded.attempts, correct=excluded.correct, last_at=excluded.last_at, "
            "review_step=excluded.review_step, next_review=excluded.next_review, source=excluded.source",
            (cid, s.topic, s.p, s.attempts, s.correct, s.last_at, s.review_step, s.next_review, s.source))

    def log_attempt(self, cid: str, qid: str, tid: str, correct: Optional[bool], answer: str, context: str) -> None:
        self._exec("INSERT INTO attempts (child_id, question_id, topic_id, correct, answer, context, created_at) "
                   "VALUES (?,?,?,?,?,?,?)",
                   (cid, qid, tid, None if correct is None else int(correct), answer[:500], context, _now()))

    # ------------------------------------------------------------------ Belohnungen
    def award(self, cid: str, kind: str, amount: int, ref: str) -> bool:
        """Belohnung buchen. Gleiche (Kind, Art, Referenz) wird nur einmal gebucht; Rückgabe: wirklich neu?"""
        if amount <= 0:
            return False
        cur = self._exec("INSERT OR IGNORE INTO reward_events (child_id, kind, amount, ref, created_at) VALUES (?,?,?,?,?)",
                         (cid, kind, int(amount), ref[:120], _now()))
        return cur.rowcount == 1

    def reward_total(self, cid: str, kind: str) -> int:
        r = self._one("SELECT COALESCE(SUM(amount), 0) AS n FROM reward_events WHERE child_id=? AND kind=?", (cid, kind))
        return int(r["n"]) if r else 0

    def grant_medal(self, cid: str, medal_id: str) -> bool:
        cur = self._exec("INSERT OR IGNORE INTO medals (child_id, medal_id, earned_at) VALUES (?,?,?)", (cid, medal_id, _now()))
        return cur.rowcount == 1

    def medals(self, cid: str) -> dict[str, float]:
        return {r["medal_id"]: r["earned_at"] for r in self._all("SELECT medal_id, earned_at FROM medals WHERE child_id=?", (cid,))}

    def practice_count_today(self, cid: str) -> int:
        start = time.mktime(time.localtime()[:3] + (0, 0, 0, 0, 0, -1))
        r = self._one("SELECT COUNT(*) AS n FROM attempts WHERE child_id=? AND created_at>=? AND context IN ('practice','review')",
                      (cid, start))
        return int(r["n"]) if r else 0

    def attempt_count(self, cid: str) -> int:
        r = self._one("SELECT COALESCE(MAX(id), 0) AS n FROM attempts WHERE child_id=?", (cid,))
        return int(r["n"]) if r else 0

    def recent_results(self, cid: str, limit: int = 5) -> list[Optional[int]]:
        return [r["correct"] for r in self._all("SELECT correct FROM attempts WHERE child_id=? ORDER BY id DESC LIMIT ?", (cid, limit))]

    def recent_questions(self, cid: str, tid: str, limit: int = 6) -> set[str]:
        rows = self._all("SELECT question_id FROM attempts WHERE child_id=? AND topic_id=? "
                         "ORDER BY id DESC LIMIT ?", (cid, tid, limit))
        return {r["question_id"] for r in rows}

    def attempts(self, cid: str, since: float = 0, limit: int = 500) -> list[dict[str, Any]]:
        rows = self._all("SELECT * FROM attempts WHERE child_id=? AND created_at>=? ORDER BY id DESC LIMIT ?",
                         (cid, since, limit))
        return [dict(r) for r in rows]

    def active_days(self, cid: str, days: int = 60) -> list[str]:
        since = _now() - days * 86400
        rows = self._all("SELECT DISTINCT date(created_at, 'unixepoch', 'localtime') d FROM ("
                         "SELECT created_at FROM attempts WHERE child_id=? AND created_at>=? UNION ALL "
                         "SELECT created_at FROM vocab_log WHERE child_id=? AND created_at>=?) ORDER BY d DESC",
                         (cid, since, cid, since))
        return [r["d"] for r in rows]

    def active_seconds(self, cid: str, since: float) -> float:
        """估算学习时长：相邻两次作答（做题和背单词）的间隔累加，单个间隔最多算 3 分钟，第一次算 1 分钟。"""
        rows = self._all("SELECT created_at FROM attempts WHERE child_id=? AND created_at>=? UNION ALL "
                         "SELECT created_at FROM vocab_log WHERE child_id=? AND created_at>=? ORDER BY created_at",
                         (cid, since, cid, since))
        total, prev = 0.0, None
        for r in rows:
            t = r["created_at"]
            total += 60.0 if prev is None else min(t - prev, 180.0)
            prev = t
        return total

    # ------------------------------------------------------------------ 诊断
    def save_diagnosis(self, cid: str, subject: str, title: str, state: dict[str, Any]) -> None:
        now = _now()
        self._exec("INSERT INTO diagnoses (id, child_id, subject, title, state, done, created_at, updated_at) "
                   "VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET state=excluded.state, "
                   "done=excluded.done, updated_at=excluded.updated_at",
                   (state["id"], cid, subject, title, json.dumps(state, ensure_ascii=False),
                    int(state["done"]), now, now))

    def diagnosis(self, did: str) -> Optional[dict[str, Any]]:
        r = self._one("SELECT * FROM diagnoses WHERE id=?", (did,))
        if not r:
            return None
        return {"childId": r["child_id"], "subject": r["subject"], "title": r["title"],
                "state": json.loads(r["state"]), "createdAt": r["created_at"]}

    def diagnoses(self, cid: str, limit: int = 20) -> list[dict[str, Any]]:
        rows = self._all("SELECT id, subject, title, done, created_at, state FROM diagnoses WHERE child_id=? "
                         "ORDER BY created_at DESC LIMIT ?", (cid, limit))
        return [{"id": r["id"], "subject": r["subject"], "title": r["title"], "done": bool(r["done"]),
                 "createdAt": r["created_at"], "state": json.loads(r["state"])} for r in rows]

    # ------------------------------------------------------------------ AI 对话
    def log_tutor(self, cid: str, topic: Optional[str], role: str, content: str, flagged: bool = False) -> None:
        self._exec("INSERT INTO tutor_log (child_id, topic_id, role, content, flagged, created_at) "
                   "VALUES (?,?,?,?,?,?)", (cid, topic, role, content[:4000], int(flagged), _now()))

    def tutor_count_today(self, cid: str) -> int:
        start = time.mktime(time.localtime()[:3] + (0, 0, 0, 0, 0, -1))
        r = self._one("SELECT COUNT(*) n FROM tutor_log WHERE child_id=? AND role='child' AND created_at>=?",
                      (cid, start))
        return int(r["n"]) if r else 0

    def purge_tutor_log(self, days: int) -> int:
        """AI 对话记录只保留 days 天（数据最小化）。"""
        if days <= 0:
            return 0
        cur = self._exec("DELETE FROM tutor_log WHERE created_at < ?", (_now() - days * 86400,))
        return cur.rowcount

    def tutor_log(self, cid: str, limit: int = 200) -> list[dict[str, Any]]:
        rows = self._all("SELECT topic_id, role, content, flagged, created_at FROM tutor_log WHERE child_id=? "
                         "ORDER BY id DESC LIMIT ?", (cid, limit))
        return [dict(r) for r in rows]

    # ------------------------------------------------------------------ 背单词
    def vocab_states(self, cid: str) -> dict[str, VocabState]:
        rows = self._all("SELECT * FROM vocab_state WHERE child_id=?", (cid,))
        return {r["word_id"]: VocabState(word=r["word_id"], step=r["step"], due=r["due"], reps=r["reps"],
                                         lapses=r["lapses"], correct=r["correct"], wrong=r["wrong"],
                                         first_at=r["first_at"], last_at=r["last_at"]) for r in rows}

    def save_vocab(self, cid: str, s: VocabState, result: str, mode: str, kind: str) -> None:
        with self._lock:
            self.db.execute(
                "INSERT INTO vocab_state (child_id, word_id, step, due, reps, lapses, correct, wrong, first_at, last_at) "
                "VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(child_id, word_id) DO UPDATE SET step=excluded.step, "
                "due=excluded.due, reps=excluded.reps, lapses=excluded.lapses, correct=excluded.correct, "
                "wrong=excluded.wrong, first_at=excluded.first_at, last_at=excluded.last_at",
                (cid, s.word, s.step, s.due, s.reps, s.lapses, s.correct, s.wrong, s.first_at, s.last_at))
            self.db.execute("INSERT INTO vocab_log (child_id, word_id, result, mode, kind, created_at) "
                            "VALUES (?,?,?,?,?,?)", (cid, s.word, result, mode, kind, s.last_at))
            self.db.commit()

    def vocab_log(self, cid: str, since: float = 0, limit: int = 5000) -> list[dict[str, Any]]:
        rows = self._all("SELECT word_id, result, mode, kind, created_at FROM vocab_log WHERE child_id=? "
                         "AND created_at>=? ORDER BY id DESC LIMIT ?", (cid, since, limit))
        return [dict(r) for r in rows]

    # ------------------------------------------------------------------ KI-Lernpfade
    _PATH_COLS = ("id", "child_id", "subject", "grade", "lang", "goal", "spec", "title", "description", "status",
                  "stage", "done", "total", "error", "backend", "created_by", "created_at", "updated_at")

    def create_path(self, cid: str, subject: str, grade: int, lang: str, goal: str, spec: dict[str, Any],
                    created_by: str) -> str:
        pid = uuid.uuid4().hex[:12]
        now = _now()
        self._exec("INSERT INTO paths (id, child_id, subject, grade, lang, goal, spec, status, created_by, "
                   "created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                   (pid, cid, subject, grade, lang, goal, json.dumps(spec, ensure_ascii=False), "queued",
                    created_by, now, now))
        return pid

    def update_path(self, pid: str, **fields: Any) -> None:
        allowed = {"title", "description", "status", "stage", "done", "total", "error", "data", "backend"}
        sets = {k: v for k, v in fields.items() if k in allowed}
        if not sets:
            return
        sets["updated_at"] = _now()
        cols = ", ".join(f"{k}=?" for k in sets)
        self._exec(f"UPDATE paths SET {cols} WHERE id=?", (*sets.values(), pid))

    @staticmethod
    def _path_dict(r: sqlite3.Row, with_data: bool = False) -> dict[str, Any]:
        d = {"id": r["id"], "childId": r["child_id"], "subject": r["subject"], "grade": r["grade"],
             "lang": r["lang"], "goal": r["goal"], "spec": json.loads(r["spec"] or "{}"), "title": r["title"],
             "description": r["description"], "status": r["status"], "stage": r["stage"], "done": r["done"],
             "total": r["total"], "error": r["error"], "backend": r["backend"], "createdBy": r["created_by"],
             "createdAt": r["created_at"], "updatedAt": r["updated_at"]}
        if with_data:
            d["data"] = json.loads(r["data"]) if r["data"] else None
        return d

    def get_path(self, pid: str, with_data: bool = False) -> Optional[dict[str, Any]]:
        r = self._one("SELECT * FROM paths WHERE id=?", (pid,))
        return self._path_dict(r, with_data) if r else None

    def paths(self, cid: str) -> list[dict[str, Any]]:
        cols = ", ".join(self._PATH_COLS)
        rows = self._all(f"SELECT {cols} FROM paths WHERE child_id=? ORDER BY created_at DESC", (cid,))
        return [self._path_dict(r) for r in rows]

    def ready_paths(self) -> list[dict[str, Any]]:
        rows = self._all("SELECT * FROM paths WHERE status='ready' ORDER BY created_at")
        return [self._path_dict(r, with_data=True) for r in rows]

    def paths_created_since(self, cid: str, since: float) -> int:
        r = self._one("SELECT COUNT(*) n FROM paths WHERE child_id=? AND created_at>=?", (cid, since))
        return int(r["n"]) if r else 0

    def fail_stale_paths(self) -> int:
        cur = self._exec("UPDATE paths SET status='failed', error='paths.interrupted', updated_at=? "
                         "WHERE status IN ('queued', 'generating')", (_now(),))
        return cur.rowcount

    def delete_path(self, pid: str) -> None:
        self._exec("DELETE FROM paths WHERE id=?", (pid,))

    # ------------------------------------------------------------------ 导出
    # ------------------------------------------------------------ Meldungen (KI-Inhalte, Aufgabenfehler)
    def add_report(self, fid: str, cid: str, kind: str, ref: str, reason: str, excerpt: str, lang: str) -> str:
        rid = uuid.uuid4().hex[:16]
        self._exec("INSERT INTO reports (id, family_id, child_id, kind, ref, reason, excerpt, lang, created_at) "
                   "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", (rid, fid, cid, kind, ref, reason, excerpt, lang, _now()))
        return rid

    def reports_count_since(self, cid: str, since: float) -> int:
        r = self._one("SELECT COUNT(*) AS n FROM reports WHERE child_id = ? AND created_at >= ?", (cid, since))
        return int(r["n"]) if r else 0

    def reports(self, status: str = "open", limit: int = 200) -> list[dict[str, Any]]:
        rows = self._all("SELECT * FROM reports WHERE status = ? ORDER BY created_at DESC LIMIT ?", (status, limit))
        return [dict(r) for r in rows]

    def purge_reports(self, days: int = 365) -> int:
        return self._exec("DELETE FROM reports WHERE created_at < ?", (_now() - days * 86400,)).rowcount

    def set_report_status(self, rid: str, status: str) -> None:
        self._exec("UPDATE reports SET status = ? WHERE id = ?", (status, rid))

    def export_child(self, cid: str) -> dict[str, Any]:
        return {
            "child": self.child(cid),
            "mastery": [dict(r) for r in self._all("SELECT * FROM mastery WHERE child_id=?", (cid,))],
            "attempts": self.attempts(cid, limit=100000),
            "diagnoses": self.diagnoses(cid, limit=1000),
            "tutor": self.tutor_log(cid, limit=100000),
            "vocab": [dict(r) for r in self._all("SELECT * FROM vocab_state WHERE child_id=?", (cid,))],
            "vocabLog": self.vocab_log(cid, limit=1000000),
            "paths": [self.get_path(p["id"], with_data=True) for p in self.paths(cid)],
        }
