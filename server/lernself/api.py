"""LernSelf HTTP API。"""
from __future__ import annotations

import hmac
import json
import logging
import os
import re
import time
from contextlib import asynccontextmanager
from datetime import date, timedelta
from pathlib import Path
from typing import Any, Optional

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from pydantic import BaseModel, Field
from starlette.routing import Route

from . import diagnosis as diag
from . import mastery as M
from .auth import hash_secret, make_token, read_token, verify_secret
from .config import Settings
from .content import GRADE_LABELS, ContentStore
from .judge import judge
from .mcp_curriculum import KeyGuard, build_mcp
from .ratelimit import RateLimiter
from .store import Store
from .tutor import TutorRequest, TutorService
from .vocab import VocabStore, apply_result, day_start

log = logging.getLogger("lernself")

FAMILY_TTL = 180 * 86400
PARENT_TTL = 15 * 60
CONSENT_VERSION = "2026-10"
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

PRAISE = ["回答正确", "正确", "答对了"]
COMFORT = ["回答不正确", "这题没答对，先看解析"]


# ---------------------------------------------------------------------- 请求体

class RegisterBody(BaseModel):
    email: str
    password: str = Field(min_length=8, max_length=200)
    consent: bool


class LoginBody(BaseModel):
    email: str
    password: str


class PinBody(BaseModel):
    pin: str = Field(pattern=r"^\d{4,6}$")


class ChildBody(BaseModel):
    nickname: str = Field(min_length=1, max_length=12)
    avatar: int = Field(default=0, ge=0, le=11)
    grade: int = Field(ge=1, le=16)
    subjects: Optional[list[str]] = None


class ChildPatch(BaseModel):
    nickname: Optional[str] = Field(default=None, min_length=1, max_length=12)
    avatar: Optional[int] = Field(default=None, ge=0, le=11)
    grade: Optional[int] = Field(default=None, ge=1, le=16)
    subjects: Optional[list[str]] = None
    dailyGoal: Optional[int] = Field(default=None, ge=3, le=60)
    dailyMinutes: Optional[int] = Field(default=None, ge=0, le=240)   # 0 表示不限
    vocabBook: Optional[str] = Field(default=None, max_length=40)
    vocabDaily: Optional[int] = Field(default=None, ge=0, le=50)      # 0 表示只复习不学新词


class FamilySettings(BaseModel):
    aiTutor: Optional[bool] = None


class DeleteFamilyBody(BaseModel):
    password: str


class DiagnosisBody(BaseModel):
    subject: str
    grade: int
    unit: Optional[str] = None
    topics: Optional[list[str]] = None


class AnswerBody(BaseModel):
    questionId: str
    answer: str = ""
    skip: bool = False
    selfCorrect: Optional[bool] = None


class AttemptBody(AnswerBody):
    context: str = Field(default="practice", pattern=r"^(practice|review)$")


class VocabReviewBody(BaseModel):
    wordId: str = Field(max_length=60)
    result: str = Field(pattern=r"^(again|hard|good)$")
    mode: str = Field(default="card", pattern=r"^(card|choice|spell)$")
    kind: str = Field(default="review", pattern=r"^(new|review)$")


class TutorBody(BaseModel):
    mode: str = Field(pattern=r"^(explain|hint|chat)$")
    topicId: str
    questionId: Optional[str] = None
    answer: str = ""
    tries: int = 0
    message: str = Field(default="", max_length=600)
    history: list[dict[str, str]] = Field(default_factory=list)


# ---------------------------------------------------------------------- 应用

def create_app(cfg: Optional[Settings] = None, tutor: Optional[TutorService] = None) -> FastAPI:
    cfg = cfg or Settings()
    content = ContentStore(cfg.packs_dir, cfg.commercial)
    vocab = VocabStore(cfg.vocab_dir, cfg.commercial)
    store = Store(cfg.db_path)
    tutor_service = tutor or TutorService(cfg)
    limiter = RateLimiter()
    store.purge_tutor_log(cfg.tutor_log_days)

    mcp = build_mcp(content) if cfg.curriculum_api_key else None
    mcp_asgi = None
    if mcp is not None:
        mcp_route = mcp.streamable_http_app().routes[0]
        mcp_asgi = KeyGuard(mcp_route.app, cfg.curriculum_api_key)
    else:
        log.info("没有设置 LERNSELF_CURRICULUM_KEY：课程 MCP 服务和 /api/curriculum 接口不开放")

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        if mcp is not None:
            async with mcp.session_manager.run():
                yield
        else:
            yield
        store.close()

    app = FastAPI(title="LernSelf API", version="0.1.0", lifespan=lifespan)
    app.state.cfg, app.state.content, app.state.store, app.state.tutor = cfg, content, store, tutor_service
    app.state.vocab = vocab
    app.add_middleware(CORSMiddleware, allow_origins=cfg.cors_origins, allow_credentials=False,
                       allow_methods=["*"], allow_headers=["*"])
    if mcp_asgi is not None:
        app.router.routes.insert(0, Route("/mcp", endpoint=mcp_asgi, methods=["GET", "POST", "DELETE"]))

    def client_ip(request: Request) -> str:
        return request.client.host if request.client else "?"

    # ------------------------------------------------------------------ 鉴权依赖
    def _token(authorization: Optional[str]) -> dict[str, Any]:
        if not authorization or not authorization.lower().startswith("bearer "):
            raise HTTPException(401, "请先登录")
        payload = read_token(cfg.secret, authorization[7:].strip())
        if not payload or not store.family(payload["f"]):
            raise HTTPException(401, "登录已过期，请重新登录")
        return payload

    def family_auth(authorization: Optional[str] = Header(default=None)) -> str:
        return _token(authorization)["f"]

    def parent_auth(authorization: Optional[str] = Header(default=None)) -> str:
        p = _token(authorization)
        if p["s"] != "parent":
            raise HTTPException(403, "需要家长 PIN")
        return p["f"]

    def own_child(cid: str, fid: str) -> dict[str, Any]:
        child = store.child(cid)
        if not child or child["familyId"] != fid:
            raise HTTPException(404, "找不到这个孩子")
        return child

    def curriculum_key(x_lernself_key: Optional[str] = Header(default=None)) -> None:
        # 这些接口带参考答案，没配置密钥时不开放
        if not cfg.curriculum_api_key:
            raise HTTPException(404, "未开放")
        if not x_lernself_key or not hmac.compare_digest(x_lernself_key, cfg.curriculum_api_key):
            raise HTTPException(401, "需要 X-LernSelf-Key")

    def topic_or_404(tid: str):
        t = content.topics.get(tid)
        if not t:
            raise HTTPException(404, "找不到这个知识点")
        return t

    def child_subjects(child: dict[str, Any]) -> list[str]:
        allowed = [s["id"] for s in content.subjects()]
        chosen = child["settings"].get("subjects")
        return [s for s in (chosen or allowed) if s in allowed] or allowed

    # ------------------------------------------------------------------ 元信息
    @app.get("/api/health")
    def health() -> dict[str, Any]:
        return {"ok": True, "topics": len(content.topics), "questions": len(content.questions)}

    @app.get("/api/meta")
    def meta() -> dict[str, Any]:
        return {
            "commercialMode": cfg.commercial,
            "packs": [p.public() for p in content.packs.values()],
            "blockedPacks": content.blocked,
            "tutorBackend": tutor_service.backend.name,
            "grades": [{"grade": g, "label": l} for g, l in GRADE_LABELS.items()],
            "helpline": cfg.helpline,
            "consentVersion": CONSENT_VERSION,
            "operator": cfg.operator,
            "tutorLogDays": cfg.tutor_log_days,
            "vocabPacks": vocab.packs_public(),
            "vocabBlocked": vocab.blocked,
        }

    # ------------------------------------------------------------------ 账号
    @app.post("/api/auth/register")
    def register(body: RegisterBody, request: Request) -> dict[str, Any]:
        limiter.check(f"reg:{client_ip(request)}", limit=10, window=3600)
        if not body.consent:
            raise HTTPException(400, "需要家长同意隐私说明")
        email = body.email.strip().lower()
        if not EMAIL_RE.match(email):
            raise HTTPException(400, "邮箱格式不对")
        if store.family_by_email(email):
            raise HTTPException(409, "这个邮箱已经注册过")
        fid = store.create_family(email, hash_secret(body.password))
        store.update_family_settings(fid, {"consentVersion": CONSENT_VERSION})
        return {"token": make_token(cfg.secret, fid, "family", FAMILY_TTL), "hasPin": False}

    @app.post("/api/auth/login")
    def login(body: LoginBody, request: Request) -> dict[str, Any]:
        key = f"login:{client_ip(request)}:{body.email.strip().lower()}"
        limiter.check(key, limit=8, window=900)
        row = store.family_by_email(body.email)
        if not row or not verify_secret(body.password, row["pw_hash"]):
            limiter.hit(key)
            time.sleep(0.3)
            raise HTTPException(401, "邮箱或密码不对")
        limiter.reset(key)
        return {"token": make_token(cfg.secret, row["id"], "family", FAMILY_TTL), "hasPin": bool(row["pin_hash"])}

    @app.get("/api/family")
    def family(fid: str = Depends(family_auth)) -> dict[str, Any]:
        row = store.family(fid)
        settings = store.family_settings(fid)
        return {"children": [{k: c[k] for k in ("id", "nickname", "avatar", "grade")} for c in store.children(fid)],
                "hasPin": bool(row["pin_hash"]), "email": row["email"],
                "settings": {"aiTutor": settings.get("aiTutor", True)}}

    @app.post("/api/family/pin")
    def set_pin(body: PinBody, authorization: Optional[str] = Header(default=None)) -> dict[str, Any]:
        p = _token(authorization)
        row = store.family(p["f"])
        if row["pin_hash"] and p["s"] != "parent":
            raise HTTPException(403, "修改 PIN 需要先输入旧 PIN")
        store.set_pin(p["f"], hash_secret(body.pin))
        return {"token": make_token(cfg.secret, p["f"], "parent", PARENT_TTL)}

    @app.post("/api/family/parent-session")
    def parent_session(body: PinBody, fid: str = Depends(family_auth)) -> dict[str, Any]:
        row = store.family(fid)
        key = f"pin:{fid}"
        # PIN 只有 4 到 6 位：连续输错 5 次锁 15 分钟，防止孩子或别人试出来
        limiter.check(key, limit=5, window=900, message="PIN 错误次数太多，请 15 分钟后再试")
        if not verify_secret(body.pin, row["pin_hash"]):
            limiter.hit(key)
            time.sleep(0.5)
            raise HTTPException(401, "PIN 不对")
        limiter.reset(key)
        return {"token": make_token(cfg.secret, fid, "parent", PARENT_TTL), "ttl": PARENT_TTL}

    @app.patch("/api/family/settings")
    def family_settings(body: FamilySettings, fid: str = Depends(parent_auth)) -> dict[str, Any]:
        patch = {k: v for k, v in body.model_dump().items() if v is not None}
        return store.update_family_settings(fid, patch)

    @app.delete("/api/family")
    def delete_family(body: DeleteFamilyBody, fid: str = Depends(parent_auth)) -> dict[str, Any]:
        row = store.family(fid)
        if not verify_secret(body.password, row["pw_hash"]):
            raise HTTPException(401, "密码不对")
        store.delete_family(fid)
        return {"deleted": True}

    @app.post("/api/family/children")
    def add_child(body: ChildBody, fid: str = Depends(parent_auth)) -> dict[str, Any]:
        if len(store.children(fid)) >= 6:
            raise HTTPException(400, "最多 6 个孩子")
        settings = {"subjects": body.subjects or [], "dailyGoal": 10, "dailyMinutes": 30}
        cid = store.add_child(fid, body.nickname.strip(), body.avatar, body.grade, settings)
        return store.child(cid)

    @app.patch("/api/family/children/{cid}")
    def patch_child(cid: str, body: ChildPatch, fid: str = Depends(parent_auth)) -> dict[str, Any]:
        own_child(cid, fid)
        settings = {}
        if body.subjects is not None:
            settings["subjects"] = body.subjects
        if body.dailyGoal is not None:
            settings["dailyGoal"] = body.dailyGoal
        if body.dailyMinutes is not None:
            settings["dailyMinutes"] = body.dailyMinutes
        if body.vocabBook is not None:
            if body.vocabBook not in vocab.books:
                raise HTTPException(400, "没有这个词库")
            settings["vocabBook"] = body.vocabBook
        if body.vocabDaily is not None:
            settings["vocabDaily"] = body.vocabDaily
        store.update_child(cid, nickname=body.nickname, avatar=body.avatar, grade=body.grade,
                           settings=settings or None)
        return store.child(cid)

    @app.delete("/api/family/children/{cid}")
    def delete_child(cid: str, fid: str = Depends(parent_auth)) -> dict[str, Any]:
        own_child(cid, fid)
        store.delete_child(cid)
        return {"deleted": True}

    @app.get("/api/family/children/{cid}/export")
    def export_child(cid: str, fid: str = Depends(parent_auth)) -> JSONResponse:
        own_child(cid, fid)
        return JSONResponse(store.export_child(cid),
                            headers={"Content-Disposition": f'attachment; filename="lernself-{cid[:8]}.json"'})

    @app.get("/api/family/export")
    def export_family(fid: str = Depends(parent_auth)) -> JSONResponse:
        # DSGVO 第 15、20 条：家长可以随时拿到全家所有数据的副本
        row = store.family(fid)
        data = {"exportedAt": time.time(), "family": {"email": row["email"], "createdAt": row["created_at"],
                                                      "consentAt": row["consent_at"],
                                                      "settings": store.family_settings(fid)},
                "children": [store.export_child(c["id"]) for c in store.children(fid)]}
        return JSONResponse(data, headers={"Content-Disposition": 'attachment; filename="lernself-family.json"'})

    # ------------------------------------------------------------------ 课程目录（公开）
    @app.get("/api/subjects")
    def subjects() -> list[dict[str, Any]]:
        return content.subjects()

    @app.get("/api/subjects/{subject}/grades/{grade}")
    def grade_units(subject: str, grade: int) -> dict[str, Any]:
        units = content.volumes(subject, grade)
        return {"subject": subject, "grade": grade, "gradeLabel": GRADE_LABELS.get(grade, str(grade)),
                "units": [{**u, "topics": [{"id": t, "name": content.topics[t].name} for t in u["topics"]]}
                          for u in units]}

    @app.get("/api/topics/search")
    def search(q: str, subject: Optional[str] = None) -> list[dict[str, Any]]:
        return [t.public() for t in content.search(q, subject)]

    @app.get("/api/topics/{tid}")
    def topic(tid: str) -> dict[str, Any]:
        topic_or_404(tid)
        return content.topic_detail(tid)

    # 给 DeepTutor 插件等外部工具用，包含参考答案
    @app.get("/api/curriculum/topics/{tid}", dependencies=[Depends(curriculum_key)])
    def curriculum_topic(tid: str, questions: int = 3) -> dict[str, Any]:
        topic_or_404(tid)
        d = content.topic_detail(tid)
        d["sampleQuestions"] = [{**q.for_learner(), **q.reveal()} for q in content.by_topic.get(tid, [])[:questions]]
        d["license"] = content.packs[d["pack"]].public()["license"]
        return d

    @app.get("/api/curriculum/search", dependencies=[Depends(curriculum_key)])
    def curriculum_search(q: str, subject: Optional[str] = None, limit: int = 8) -> list[dict[str, Any]]:
        return [content.topic_detail(t.id) for t in content.search(q, subject, limit)]

    # ------------------------------------------------------------------ 孩子：首页和地图
    def streak(cid: str) -> int:
        days = set(store.active_days(cid))
        n, d = 0, date.today()
        if d.isoformat() not in days:
            d -= timedelta(days=1)
        while d.isoformat() in days:
            n += 1
            d -= timedelta(days=1)
        return n

    def latest_paths(cid: str) -> list[str]:
        ids: list[str] = []
        seen_subjects = set()
        for d in store.diagnoses(cid):
            if not d["done"] or d["subject"] in seen_subjects:
                continue
            seen_subjects.add(d["subject"])
            ids += [p["id"] for p in diag.summarize(content, d["state"])["path"]]
        return [i for i in dict.fromkeys(ids) if i in content.topics]

    def minutes_today(cid: str) -> int:
        today = time.mktime(date.today().timetuple())
        return round(store.active_seconds(cid, since=today) / 60)

    def check_time_limit(child: dict[str, Any]) -> None:
        limit = int(child["settings"].get("dailyMinutes") or 0)
        if limit and minutes_today(child["id"]) >= limit:
            raise HTTPException(423, "今天的学习时间已用完，明天再继续")

    def vocab_daily(child: dict[str, Any]) -> int:
        v = child["settings"].get("vocabDaily")
        return 10 if v is None else int(v)

    def vocab_brief(child: dict[str, Any]) -> Optional[dict[str, Any]]:
        book = vocab.book_for(child)
        if not book:
            return None
        o = vocab.overview(book, store.vocab_states(child["id"]), vocab_daily(child))
        return {"book": book.name, **o["today"], "learned": o["totals"]["learned"]}

    @app.get("/api/children/{cid}/home")
    def home(cid: str, fid: str = Depends(family_auth)) -> dict[str, Any]:
        child = own_child(cid, fid)
        subs = child_subjects(child)
        states = store.states(cid)
        plan = M.daily_plan(content, states, grade=child["grade"], subjects=subs, path=latest_paths(cid))
        today = time.mktime(date.today().timetuple())
        done_today = [a for a in store.attempts(cid, since=today) if a["context"] != "diagnosis"]
        mastered = sum(1 for s in states.values() if s.p >= M.MASTERED and s.topic in content.topics)
        subject_list = []
        for s in content.subjects():
            if s["id"] not in subs:
                continue
            in_grade = [t for t in content.topics.values() if t.subject == s["id"] and t.grade == child["grade"]]
            got = sum(1 for t in in_grade if states.get(t.id) and states[t.id].p >= 0.8)
            subject_list.append({**s, "gradeTopics": len(in_grade), "gradeMastered": got})
        return {
            "child": {k: child[k] for k in ("id", "nickname", "avatar", "grade")},
            "gradeLabel": GRADE_LABELS.get(child["grade"], ""),
            "plan": plan, "streak": streak(cid), "mastered": mastered,
            "todayCount": len(done_today), "todayCorrect": sum(1 for a in done_today if a["correct"]),
            "dailyGoal": child["settings"].get("dailyGoal", 10),
            "minutesToday": minutes_today(cid),
            "dailyMinutes": child["settings"].get("dailyMinutes", 0),
            "stars": sum(M.stars(s.p) for s in states.values()),
            "subjects": subject_list,
            "diagnosed": sorted({d["subject"] for d in store.diagnoses(cid) if d["done"]}),
            "vocab": vocab_brief(child),
        }

    @app.get("/api/children/{cid}/map/{subject}/{grade}")
    def subject_map(cid: str, subject: str, grade: int, fid: str = Depends(family_auth)) -> dict[str, Any]:
        own_child(cid, fid)
        units = content.volumes(subject, grade)
        ids = [t for u in units for t in u["topics"]]
        states = store.states(cid, ids)
        out_units = []
        for u in units:
            topics = []
            for t in u["topics"]:
                st = states.get(t)
                topics.append({"id": t, "name": content.topics[t].name, "stars": M.stars(st.p) if st else 0,
                               "p": round(st.p, 2) if st else None, "testable": content.testable(t)})
            out_units.append({"unit": u["unit"], "term": u["term"], "topics": topics})
        return {"subject": subject, "grade": grade, "gradeLabel": GRADE_LABELS.get(grade, ""), "units": out_units}

    # ------------------------------------------------------------------ 诊断
    def diag_payload(state: dict[str, Any]) -> dict[str, Any]:
        item = diag.next_item(content, state)
        if item:
            q = item["question"]
            t = content.topics[item["topic"]]
            return {"id": state["id"], "done": False, "progress": {"asked": len(state["log"]), "budget": state["budget"]},
                    "item": {"question": q.for_learner(), "attempt": item["attempt"],
                             "topic": {"id": t.id, "name": t.name, "gradeLabel": GRADE_LABELS.get(t.grade, "")}}}
        return {"id": state["id"], "done": True, "summary": diag.summarize(content, state)}

    @app.post("/api/children/{cid}/diagnoses")
    def start_diagnosis(cid: str, body: DiagnosisBody, fid: str = Depends(family_auth)) -> dict[str, Any]:
        check_time_limit(own_child(cid, fid))
        if body.topics:
            targets, mode, title = body.topics, "target", "、".join(content.topics[t].name for t in body.topics[:2]
                                                                     if t in content.topics)
        else:
            units = content.volumes(body.subject, body.grade)
            if body.unit:
                units = [u for u in units if u["unit"] == body.unit]
            targets = [t for u in units for t in u["topics"]]
            mode = "screen" if len(targets) > 6 else "target"
            title = body.unit or f"{GRADE_LABELS.get(body.grade, body.grade)}全册"
        targets = [t for t in targets if t in content.topics]
        if not targets:
            raise HTTPException(404, "这个范围没有知识点")
        known = {tid: s.p for tid, s in store.states(cid).items() if s.attempts >= 3}
        try:
            state = diag.create(content, targets, mode=mode, known=known)
        except ValueError as e:
            raise HTTPException(400, str(e))
        payload = diag_payload(state)
        store.save_diagnosis(cid, body.subject, title, state)
        return payload

    @app.get("/api/children/{cid}/diagnoses")
    def list_diagnoses(cid: str, fid: str = Depends(family_auth)) -> list[dict[str, Any]]:
        own_child(cid, fid)
        out = []
        for d in store.diagnoses(cid):
            s = diag.summarize(content, d["state"])
            out.append({"id": d["id"], "subject": d["subject"], "title": d["title"], "done": d["done"],
                        "createdAt": d["createdAt"], "asked": s["asked"], "roots": s["roots"][:3],
                        "counts": s["counts"]})
        return out

    @app.get("/api/children/{cid}/diagnoses/{did}")
    def get_diagnosis(cid: str, did: str, fid: str = Depends(family_auth)) -> dict[str, Any]:
        own_child(cid, fid)
        d = store.diagnosis(did)
        if not d or d["childId"] != cid:
            raise HTTPException(404, "找不到这次诊断")
        payload = diag_payload(d["state"])
        store.save_diagnosis(cid, d["subject"], d["title"], d["state"])
        return payload

    @app.post("/api/children/{cid}/diagnoses/{did}/answer")
    def answer_diagnosis(cid: str, did: str, body: AnswerBody, fid: str = Depends(family_auth)) -> dict[str, Any]:
        own_child(cid, fid)
        d = store.diagnosis(did)
        if not d or d["childId"] != cid:
            raise HTTPException(404, "找不到这次诊断")
        state = d["state"]
        cur = state.get("current")
        if not cur or cur["q"] != body.questionId:
            # 重复提交或页面过期：直接返回当前状态
            return {"stale": True, **diag_payload(state)}
        q = content.questions[cur["q"]]
        if body.skip:
            ok = False
        elif q.type == "self":
            ok = bool(body.selfCorrect)
        else:
            ok = bool(judge(q, body.answer).correct)
        diag.apply(content, state, ok, body.answer)
        store.log_attempt(cid, q.id, q.topic, ok, body.answer, "diagnosis")
        payload = diag_payload(state)
        store.save_diagnosis(cid, d["subject"], d["title"], state)
        if payload["done"]:
            seed_mastery(cid, payload["summary"])
        return {"correct": ok, "reveal": q.reveal(), **payload}

    def seed_mastery(cid: str, summary: dict[str, Any]) -> None:
        init = M.from_diagnosis(summary["beliefs"], summary["tested"])
        states = store.states(cid, init.keys())
        for tid, p in init.items():
            st = states.get(tid)
            if st and st.attempts >= 3 and st.source != "diagnosis":
                continue
            st = st or M.TopicState(topic=tid)
            st.p, st.source = p, "diagnosis"
            if p >= M.MASTERED and st.review_step < 0:
                st.review_step, st.next_review = 0, time.time() + M.REVIEW_DAYS[0] * 86400
            store.save_state(cid, st)

    # ------------------------------------------------------------------ 学习和练习
    @app.get("/api/children/{cid}/topics/{tid}")
    def child_topic(cid: str, tid: str, fid: str = Depends(family_auth)) -> dict[str, Any]:
        own_child(cid, fid)
        topic_or_404(tid)
        d = content.topic_detail(tid)
        states = store.states(cid, [tid] + [p["id"] for p in d["prerequisites"]])
        st = states.get(tid)
        d["state"] = st.public() if st else {"topic": tid, "p": None, "stars": 0, "attempts": 0}
        for p in d["prerequisites"]:
            ps = states.get(p["id"])
            p["stars"] = M.stars(ps.p) if ps else 0
        return d

    @app.post("/api/children/{cid}/practice/{tid}/next")
    def next_practice(cid: str, tid: str, fid: str = Depends(family_auth)) -> dict[str, Any]:
        child = own_child(cid, fid)
        topic_or_404(tid)
        check_time_limit(child)
        st = store.states(cid, [tid]).get(tid)
        recent = store.recent_questions(cid, tid, limit=max(2, len(content.by_topic.get(tid, [])) - 1))
        q = M.pick_practice(content, tid, st.p if st else 0.3, recent, rnd_key=int(time.time()))
        if not q:
            raise HTTPException(404, "这个知识点还没有题目")
        return {"question": q.for_learner()}

    @app.get("/api/children/{cid}/questions/{qid}/reveal")
    def reveal_self_check(cid: str, qid: str, fid: str = Depends(family_auth)) -> dict[str, Any]:
        # 只给开放题（孩子对照参考答案自己判断）用；其它题型必须先作答
        own_child(cid, fid)
        q = content.questions.get(qid)
        if not q:
            raise HTTPException(404, "找不到这道题")
        if q.type != "self":
            raise HTTPException(403, "这道题要先作答")
        return q.reveal()

    @app.post("/api/children/{cid}/attempts")
    def attempt(cid: str, body: AttemptBody, fid: str = Depends(family_auth)) -> dict[str, Any]:
        own_child(cid, fid)
        q = content.questions.get(body.questionId)
        if not q:
            raise HTTPException(404, "找不到这道题")
        if body.skip:
            ok: Optional[bool] = False
            reason = ""
        elif q.type == "self":
            ok, reason = body.selfCorrect, ""
        else:
            v = judge(q, body.answer)
            ok, reason = v.correct, v.reason
        st = store.states(cid, [q.topic]).get(q.topic) or M.TopicState(topic=q.topic)
        before = M.stars(st.p)
        if ok is not None:
            M.record(st, q, ok, context=body.context)
            store.save_state(cid, st)
        store.log_attempt(cid, q.id, q.topic, ok, body.answer, body.context)
        after = M.stars(st.p)
        n = st.attempts
        out: dict[str, Any] = {
            "correct": ok, "reason": reason, "reveal": q.reveal(), "state": st.public(),
            "starsBefore": before, "starsAfter": after,
            "message": (PRAISE if ok else COMFORT)[n % (len(PRAISE) if ok else len(COMFORT))],
        }
        if not ok and st.attempts >= 3 and st.p < 0.25:
            weak_pre = sorted(content.prereqs.get(q.topic, []),
                              key=lambda x: (store.states(cid, [x[0]]).get(x[0]).p
                                             if store.states(cid, [x[0]]).get(x[0]) else 0.5))
            if weak_pre:
                p = weak_pre[0][0]
                out["suggest"] = {"id": p, "name": content.topics[p].name,
                                  "text": f"先回去复习一下「{content.topics[p].name}」，再回来会更容易。"}
        return out

    # ------------------------------------------------------------------ AI 辅导
    @app.post("/api/children/{cid}/tutor")
    async def tutor_route(cid: str, body: TutorBody, fid: str = Depends(family_auth)) -> StreamingResponse:
        child = own_child(cid, fid)
        topic_or_404(body.topicId)
        limiter.check(f"tutor:{cid}", limit=12, window=60, message="AI 助教正忙，请稍后再问")
        limiter.hit(f"tutor:{cid}")
        if store.tutor_count_today(cid) >= cfg.tutor_daily_limit:
            raise HTTPException(429, "今天的 AI 助教次数已用完，明天再来")
        detail = content.topic_detail(body.topicId)
        qinfo = None
        if body.questionId and body.questionId in content.questions:
            q = content.questions[body.questionId]
            qinfo = {**q.for_learner(), **q.reveal()}
        ai_enabled = store.family_settings(fid).get("aiTutor", True)
        req = TutorRequest(mode=body.mode, child_id=cid, grade_label=GRADE_LABELS.get(child["grade"], ""),
                           topic=detail, message=body.message, question=qinfo, child_answer=body.answer[:200],
                           tries=body.tries, history=body.history[-6:], session_key=f"{cid}:{body.topicId}")
        child_text = body.message if body.mode == "chat" else f"[{body.mode}]"
        store.log_tutor(cid, body.topicId, "child", child_text)

        async def events():
            reply, flag = [], ""
            async for ev in tutor_service.run(req, ai_enabled=ai_enabled):
                if ev["type"] in ("delta", "blocked", "notice"):
                    reply.append(ev["text"])
                if ev["type"] == "blocked":
                    flag = ev.get("flag", "")
                yield f"data: {json.dumps(ev, ensure_ascii=False)}\n\n"
            store.log_tutor(cid, body.topicId, "tutor", "".join(reply), flagged=bool(flag))

        return StreamingResponse(events(), media_type="text/event-stream",
                                 headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})

    # ------------------------------------------------------------------ 背单词
    @app.get("/api/vocab/books")
    def vocab_books() -> dict[str, Any]:
        return {"books": [b.public() for b in vocab.books.values()], "packs": vocab.packs_public()}

    @app.get("/api/children/{cid}/vocab")
    def vocab_overview(cid: str, fid: str = Depends(family_auth)) -> dict[str, Any]:
        child = own_child(cid, fid)
        o = vocab.overview(vocab.book_for(child), store.vocab_states(cid), vocab_daily(child))
        return {**o, "minutesToday": minutes_today(cid), "dailyMinutes": child["settings"].get("dailyMinutes", 0)}

    @app.post("/api/children/{cid}/vocab/session")
    def vocab_session(cid: str, fid: str = Depends(family_auth)) -> dict[str, Any]:
        child = own_child(cid, fid)
        check_time_limit(child)
        book = vocab.book_for(child)
        if not book:
            raise HTTPException(404, "还没有可用的词库")
        return vocab.build_session(book, store.vocab_states(cid), vocab_daily(child), seed=f"{cid}:{day_start()}")

    @app.post("/api/children/{cid}/vocab/review")
    def vocab_review(cid: str, body: VocabReviewBody, fid: str = Depends(family_auth)) -> dict[str, Any]:
        own_child(cid, fid)
        if body.wordId not in vocab.words:
            raise HTTPException(404, "没有这个单词")
        limiter.check(f"vocab:{cid}", limit=120, window=60, message="操作太快了，请稍后再试")
        limiter.hit(f"vocab:{cid}")
        st = store.vocab_states(cid).get(body.wordId)
        st = apply_result(st, body.wordId, body.result)
        store.save_vocab(cid, st, body.result, body.mode, body.kind)
        return {"state": st.public()}

    @app.get("/api/children/{cid}/vocab/words")
    def vocab_words(cid: str, which: str = Query(default="wrong", alias="list"),
                    fid: str = Depends(family_auth)) -> list[dict[str, Any]]:
        own_child(cid, fid)
        states = [s for s in store.vocab_states(cid).values() if s.word in vocab.words]
        if which == "wrong":
            states = sorted((s for s in states if s.wrong > 0 and not s.mastered), key=lambda s: -s.last_at)
        elif which == "mastered":
            states = sorted((s for s in states if s.mastered), key=lambda s: -s.last_at)
        elif which == "learned":
            states = sorted(states, key=lambda s: -s.last_at)
        else:
            raise HTTPException(400, "list 只能是 wrong、learned 或 mastered")
        return [{**vocab.words[s.word].public(), "state": s.public()} for s in states[:300]]

    def vocab_report(cid: str, child: dict[str, Any]) -> Optional[dict[str, Any]]:
        book = vocab.book_for(child)
        if not book:
            return None
        o = vocab.overview(book, store.vocab_states(cid), vocab_daily(child))
        logs = store.vocab_log(cid, since=time.time() - 7 * 86400)
        return {"book": book.public(), "books": o["books"], "dailyNew": o["dailyNew"], "totals": o["totals"],
                "weekReviews": len(logs), "weekNew": sum(1 for x in logs if x["kind"] == "new"),
                "weekCorrect": sum(1 for x in logs if x["result"] != "again"),
                "recentWrong": [w["word"] for w in o["recentWrong"]]}

    # ------------------------------------------------------------------ 家长报告
    @app.get("/api/family/children/{cid}/report")
    def report(cid: str, fid: str = Depends(parent_auth)) -> dict[str, Any]:
        child = own_child(cid, fid)
        states = store.states(cid)
        week = time.time() - 7 * 86400
        attempts = store.attempts(cid, since=week, limit=5000)
        by_subject: dict[str, dict[str, Any]] = {}
        for s in content.subjects():
            ts = [st for st in states.values() if st.topic in content.topics
                  and content.topics[st.topic].subject == s["id"]]
            by_subject[s["id"]] = {
                "name": s["name"], "practiced": len(ts),
                "mastered": sum(1 for x in ts if x.p >= M.MASTERED),
                "learning": sum(1 for x in ts if 0.55 <= x.p < M.MASTERED),
                "weak": sum(1 for x in ts if x.p < 0.55 and x.attempts > 0),
            }
        weak = sorted((st for st in states.values() if st.topic in content.topics and st.attempts > 0 and st.p < 0.55),
                      key=lambda x: x.p)[:12]
        daily: dict[str, dict[str, int]] = {}
        for a in attempts:
            day = date.fromtimestamp(a["created_at"]).isoformat()
            d = daily.setdefault(day, {"total": 0, "correct": 0})
            d["total"] += 1
            d["correct"] += int(bool(a["correct"]))
        tutor_log = store.tutor_log(cid, limit=120)
        return {
            "child": {k: child[k] for k in ("id", "nickname", "avatar", "grade")},
            "gradeLabel": GRADE_LABELS.get(child["grade"], ""), "settings": child["settings"],
            "subjects": by_subject,
            "weak": [{"id": w.topic, "name": content.topics[w.topic].name, "p": round(w.p, 2),
                      "attempts": w.attempts,
                      "gradeLabel": GRADE_LABELS.get(content.topics[w.topic].grade, "")} for w in weak],
            "week": [{"day": k, **v} for k, v in sorted(daily.items())],
            "weekTotal": len(attempts), "weekCorrect": sum(1 for a in attempts if a["correct"]),
            "streak": streak(cid),
            "minutesToday": minutes_today(cid),
            "diagnoses": list_diagnoses(cid, fid),
            "tutor": {"flagged": [t for t in tutor_log if t["flagged"]][:20], "recent": tutor_log[:40],
                      "today": store.tutor_count_today(cid), "limit": cfg.tutor_daily_limit},
            "vocab": vocab_report(cid, child),
        }

    # ------------------------------------------------------------------ 前端静态文件（单容器部署）
    web_dist = Path(os.environ.get("LERNSELF_WEB_DIR") or Path(__file__).resolve().parents[2] / "web" / "dist").resolve()
    if web_dist.exists():
        @app.get("/{path:path}", include_in_schema=False)
        def spa(path: str, request: Request):
            if path.startswith("api/"):
                raise HTTPException(404)
            f = (web_dist / path).resolve()
            if path and f.is_file() and web_dist in f.parents:
                return FileResponse(f)
            return FileResponse(web_dist / "index.html")

    return app
