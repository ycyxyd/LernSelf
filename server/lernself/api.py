"""LernSelf HTTP-API."""
from __future__ import annotations

import asyncio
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
from . import rewards as RW
from . import themes as TH
from .auth import hash_secret, make_token, read_token, verify_secret
from . import billing_rules as BR
from . import tokens as TK
from .config import Settings
from .google_login import GoogleLogin
from .mailer import Mailer
from .content import ContentStore
from .generate import GenerationError, PathSpec, build_completer, generate_path
from .i18n import (ALL_LANGS, LANG_NAMES, PATH_SUBJECTS, SCHOOL_TYPES, STATES, SUBJECTS, catalog, default_lang,
                   enabled_langs, grade_label, grade_range, helpline, lang, pick, reset_lang, school_system,
                   set_lang, subject_name, tr, use_lang)
from .judge import judge
from .mcp_curriculum import KeyGuard, build_mcp
from .ratelimit import RateLimiter
from .store import Store
from .tutor import TutorRequest, TutorService
from .tutor.safety import check_child_message
from .vocab import VocabStore, apply_result, day_start

log = logging.getLogger("lernself")

FAMILY_TTL = 180 * 86400
PARENT_TTL = 15 * 60
CONSENT_VERSION = "2026-11"
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
LANG_PATTERN = r"^(de|en|zh)$"


def ai_provider(cfg: Settings, *backends: Optional[str]) -> str:
    """Name des KI-Dienstes für Datenschutzerklärung und Elternbereich. AI_PROVIDER_NAME überschreibt."""
    if os.environ.get("AI_PROVIDER_NAME"):
        return os.environ["AI_PROVIDER_NAME"]
    names = []
    for b in backends:
        if not b or b == "offline":
            continue
        if b == "anthropic":
            name = "Anthropic (Claude)"
        elif b == "openai":
            host = re.sub(r"^https?://", "", cfg.llm_base_url).split("/")[0]
            name = host or "OpenAI-compatible service"
        elif b == "deeptutor":
            name = "DeepTutor"
        else:
            name = b
        if name not in names:
            names.append(name)
    return ", ".join(names)


def fail(status: int, key: str, **kw: Any) -> HTTPException:
    """Fehler mit Code (für die App) und übersetzter Meldung."""
    return HTTPException(status, {"code": key, "message": tr(key, **kw)})


class LangMiddleware:
    """Sprache der Anfrage aus X-Lang oder Accept-Language in die ContextVar legen."""

    def __init__(self, app) -> None:
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        headers = {k.decode("latin-1").lower(): v.decode("latin-1") for k, v in scope.get("headers", [])}
        token = set_lang(pick(headers.get("x-lang"), headers.get("accept-language")))
        try:
            await self.app(scope, receive, send)
        finally:
            reset_lang(token)


# ---------------------------------------------------------------------- Anfragen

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
    lang: Optional[str] = Field(default=None, pattern=LANG_PATTERN)
    state: Optional[str] = Field(default=None, max_length=4)
    school: Optional[str] = Field(default=None, max_length=24)


class ChildPatch(BaseModel):
    nickname: Optional[str] = Field(default=None, min_length=1, max_length=12)
    avatar: Optional[int] = Field(default=None, ge=0, le=11)
    grade: Optional[int] = Field(default=None, ge=1, le=16)
    subjects: Optional[list[str]] = None
    dailyGoal: Optional[int] = Field(default=None, ge=3, le=60)
    dailyMinutes: Optional[int] = Field(default=None, ge=0, le=240)   # 0 = ohne Grenze
    vocabBook: Optional[str] = Field(default=None, max_length=40)
    vocabDaily: Optional[int] = Field(default=None, ge=0, le=50)      # 0 = nur wiederholen
    lang: Optional[str] = Field(default=None, pattern=LANG_PATTERN)
    state: Optional[str] = Field(default=None, max_length=4)
    school: Optional[str] = Field(default=None, max_length=24)


class StyleBody(BaseModel):
    style: str = Field(min_length=1, max_length=20)


class FamilySettings(BaseModel):
    aiTutor: Optional[bool] = None
    childPaths: Optional[bool] = None
    lang: Optional[str] = Field(default=None, pattern=LANG_PATTERN)


class ReportBody(BaseModel):
    kind: str = Field(pattern=r"^(tutor|question|path)$")
    ref: str = Field(default="", max_length=80)
    reason: str = Field(default="other", pattern=r"^(wrong|inappropriate|unclear|other)$")
    excerpt: str = Field(default="", max_length=2000)


class EmailBody(BaseModel):
    email: str


class TokenBody(BaseModel):
    token: str = Field(max_length=200)


class ResetBody(BaseModel):
    token: str = Field(max_length=200)
    password: str = Field(min_length=8, max_length=200)


class DeleteFamilyBody(BaseModel):
    password: str


class PromoCodeBody(BaseModel):
    code: str = Field(min_length=4, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")


class DiagnosisBody(BaseModel):
    subject: str = ""
    grade: int = 0
    unit: Optional[str] = None
    topics: Optional[list[str]] = None
    path: Optional[str] = Field(default=None, max_length=20)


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


class PathBody(BaseModel):
    subject: str = Field(max_length=24)
    goal: str = Field(min_length=3, max_length=300)
    grade: Optional[int] = Field(default=None, ge=1, le=16)
    basics: bool = True


# ---------------------------------------------------------------------- App

def create_app(cfg: Optional[Settings] = None, tutor: Optional[TutorService] = None, completer=None,
               mailer: Optional[Mailer] = None, google: Optional[GoogleLogin] = None) -> FastAPI:
    cfg = cfg or Settings()
    mailer = mailer or Mailer(backend=cfg.mail_backend, sender=cfg.mail_from, host=cfg.smtp_host, port=cfg.smtp_port,
                              user=cfg.smtp_user, password=cfg.smtp_password, security=cfg.smtp_security, file_dir=cfg.mail_file_dir)
    if google is None and cfg.google_client_id and cfg.google_client_secret:
        google = GoogleLogin(cfg.google_client_id, cfg.google_client_secret)
    content = ContentStore(cfg.packs_dir, cfg.commercial)
    vocab = VocabStore(cfg.vocab_dir, cfg.commercial)
    store = Store(cfg.db_path)
    tutor_service = tutor or TutorService(cfg)
    completer = completer if completer is not None else build_completer(cfg)
    limiter = RateLimiter()
    jobs: set[asyncio.Task] = set()
    store.purge_tutor_log(cfg.tutor_log_days)
    store.purge_reports(365)
    stale = store.fail_stale_paths()
    if stale:
        log.info("%d unterbrochene Lernpfade als fehlgeschlagen markiert", stale)
    for p in store.ready_paths():
        try:
            d = p["data"] or {}
            content.add_path(p["id"], p["childId"], d.get("topics", []), d.get("edges", []), d.get("questions", []))
        except Exception:
            log.exception("Lernpfad %s konnte nicht geladen werden", p["id"])

    mcp = build_mcp(content) if cfg.curriculum_api_key else None
    mcp_asgi = None
    if mcp is not None:
        mcp_route = mcp.streamable_http_app().routes[0]
        mcp_asgi = KeyGuard(mcp_route.app, cfg.curriculum_api_key)
    else:
        log.info("LERNSELF_CURRICULUM_KEY fehlt: MCP-Dienst und /api/curriculum sind geschlossen")

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        if mcp is not None:
            async with mcp.session_manager.run():
                yield
        else:
            yield
        for t in list(jobs):
            t.cancel()
        store.close()

    app = FastAPI(title="LernSelf API", version="0.2.0", lifespan=lifespan)
    app.state.cfg, app.state.content, app.state.store, app.state.tutor = cfg, content, store, tutor_service
    app.state.vocab, app.state.jobs = vocab, jobs
    app.add_middleware(CORSMiddleware, allow_origins=cfg.cors_origins, allow_credentials=False,
                       allow_methods=["*"], allow_headers=["*"])
    app.add_middleware(LangMiddleware)
    if mcp_asgi is not None:
        app.router.routes.insert(0, Route("/mcp", endpoint=mcp_asgi, methods=["GET", "POST", "DELETE"]))

    def client_ip(request: Request) -> str:
        return request.client.host if request.client else "?"

    def check_rate(key: str, limit: int, window: float, msg_key: str = "rate.limited") -> None:
        try:
            limiter.check(key, limit=limit, window=window)
        except HTTPException:
            raise fail(429, msg_key)

    # ------------------------------------------------------------------ Anmeldung
    def _token(authorization: Optional[str]) -> dict[str, Any]:
        if not authorization or not authorization.lower().startswith("bearer "):
            raise fail(401, "auth.login_required")
        payload = read_token(cfg.secret, authorization[7:].strip())
        if not payload or not store.family(payload["f"]):
            raise fail(401, "auth.expired")
        # nach Passwortwechsel gelten ältere Sitzungen nicht mehr
        if payload.get("i", 0) < store.family_settings(payload["f"]).get("sessionsFrom", 0):
            raise fail(401, "auth.expired")
        return payload

    def family_auth(authorization: Optional[str] = Header(default=None)) -> str:
        return _token(authorization)["f"]

    def parent_auth(authorization: Optional[str] = Header(default=None)) -> str:
        p = _token(authorization)
        if p["s"] != "parent":
            raise fail(403, "auth.pin_required")
        return p["f"]

    def own_child(cid: str, fid: str) -> dict[str, Any]:
        child = store.child(cid)
        if not child or child["familyId"] != fid:
            raise fail(404, "child.not_found")
        return child

    def curriculum_key(x_lernself_key: Optional[str] = Header(default=None)) -> None:
        # enthält Musterlösungen: ohne Schlüssel geschlossen
        if not cfg.curriculum_api_key:
            raise fail(404, "api.closed")
        if not x_lernself_key or not hmac.compare_digest(x_lernself_key, cfg.curriculum_api_key):
            raise fail(401, "api.key_required")

    def topic_or_404(tid: str, cid: Optional[str] = None):
        t = content.topics.get(tid)
        if not t or (t.owner and t.owner != cid):
            raise fail(404, "topic.not_found")
        return t

    def question_or_404(qid: str, cid: str):
        q = content.questions.get(qid)
        if not q or not content.visible(q.topic, cid):
            raise fail(404, "question.not_found")
        return q

    def child_subjects(child: dict[str, Any]) -> list[str]:
        allowed = [s["id"] for s in content.subjects()]
        chosen = child["settings"].get("subjects")
        return [s for s in (chosen or allowed) if s in allowed] or allowed

    def child_brief(child: dict[str, Any]) -> dict[str, Any]:
        s = child["settings"]
        return {"id": child["id"], "nickname": child["nickname"], "avatar": child["avatar"], "grade": child["grade"],
                "lang": s.get("lang") or default_lang(), "state": s.get("state", ""), "school": s.get("school", ""),
                "theme": TH.theme_info(child["grade"], s.get("style"))}

    def school_text(child: dict[str, Any]) -> str:
        s = child["settings"]
        parts = []
        if s.get("school") in SCHOOL_TYPES:
            parts.append(SCHOOL_TYPES[s["school"]].get(lang(), SCHOOL_TYPES[s["school"]]["de"]))
        if s.get("state") in STATES:
            parts.append(STATES[s["state"]].get(lang(), STATES[s["state"]]["de"]))
        return ", ".join(parts)

    def clean_profile(state: Optional[str], school: Optional[str]) -> dict[str, str]:
        out = {}
        if state is not None:
            if state and state not in STATES:
                raise fail(400, "child.bad_value", field="state")
            out["state"] = state
        if school is not None:
            if school and school not in SCHOOL_TYPES:
                raise fail(400, "child.bad_value", field="school")
            out["school"] = school
        return out

    # ------------------------------------------------------------------ Meta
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
            "aiPaths": completer is not None,
            "pathsBackend": getattr(completer, "name", None),
            "aiProvider": ai_provider(cfg, tutor_service.backend.name, getattr(completer, "name", None)),
            "langs": [{"id": l, "name": LANG_NAMES[l]} for l in enabled_langs()],
            "defaultLang": default_lang(),
            "lang": lang(),
            "school": school_system(),
            "grades": [{"grade": g, "label": grade_label(g)} for g in grade_range()],
            "states": catalog(STATES) if school_system() == "de" else [],
            "schoolTypes": catalog(SCHOOL_TYPES) if school_system() == "de" else [],
            "pathSubjects": [{"id": s, "name": subject_name(s)} for s in PATH_SUBJECTS],
            "helpline": helpline(),
            "consentVersion": CONSENT_VERSION,
            "operator": cfg.operator,
            "tutorLogDays": cfg.tutor_log_days,
            "vocabPacks": vocab.packs_public(),
            "vocabBlocked": vocab.blocked,
        }

    # ------------------------------------------------------------------ Konto
    def base_url(request: Request) -> str:
        return cfg.public_url or str(request.base_url).rstrip("/")

    def send_verification(request: Request, fid: str, email: str) -> bool:
        raw = TK.issue(store, fid, "verify")
        return mailer.send("verify", email, lang(), link=f"{base_url(request)}/verify-email?token={raw}")

    @app.post("/api/auth/register")
    def register(body: RegisterBody, request: Request) -> dict[str, Any]:
        check_rate(f"reg:{client_ip(request)}", 10, 3600)
        limiter.hit(f"reg:{client_ip(request)}")
        if not body.consent:
            raise fail(400, "auth.consent_required")
        email = body.email.strip().lower()
        if not EMAIL_RE.match(email):
            raise fail(400, "auth.bad_email")
        if store.family_by_email(email):
            raise fail(409, "auth.email_taken")
        fid = store.create_family(email, hash_secret(body.password))
        store.update_family_settings(fid, {"consentVersion": CONSENT_VERSION, "lang": lang()})
        send_verification(request, fid, email)
        return {"token": make_token(cfg.secret, fid, "family", FAMILY_TTL), "hasPin": False}

    @app.post("/api/auth/login")
    def login(body: LoginBody, request: Request) -> dict[str, Any]:
        key = f"login:{client_ip(request)}:{body.email.strip().lower()}"
        check_rate(key, 8, 900)
        row = store.family_by_email(body.email)
        if not row or not verify_secret(body.password, row["pw_hash"]):
            limiter.hit(key)
            time.sleep(0.3)
            raise fail(401, "auth.bad_login")
        limiter.reset(key)
        return {"token": make_token(cfg.secret, row["id"], "family", FAMILY_TTL), "hasPin": bool(row["pin_hash"])}

    # ------------------------------------------------------------------ E-Mail bestätigen, Passwort zurücksetzen
    @app.post("/api/auth/verify/send")
    def verify_send(request: Request, fid: str = Depends(family_auth)) -> dict[str, Any]:
        check_rate(f"vsend:{fid}", 5, 3600)
        limiter.hit(f"vsend:{fid}")
        if store.family_settings(fid).get("emailVerified"):
            return {"sent": False, "verified": True}
        return {"sent": send_verification(request, fid, store.family(fid)["email"]), "verified": False}

    @app.post("/api/auth/verify")
    def verify(body: TokenBody, request: Request) -> dict[str, Any]:
        check_rate(f"verify:{client_ip(request)}", 20, 3600)
        limiter.hit(f"verify:{client_ip(request)}")
        fid = TK.redeem(store, body.token, "verify")
        if not fid:
            raise fail(400, "auth.token_invalid")
        store.update_family_settings(fid, {"emailVerified": True})
        return {"verified": True}

    @app.post("/api/auth/password/forgot")
    def password_forgot(body: EmailBody, request: Request) -> dict[str, Any]:
        email = body.email.strip().lower()
        key = f"forgot:{client_ip(request)}:{email}"
        check_rate(key, 5, 3600)
        limiter.hit(key)
        row = store.family_by_email(email)
        if row:
            raw = TK.issue(store, row["id"], "reset")
            mailer.send("reset", row["email"], lang(), link=f"{base_url(request)}/reset-password?token={raw}")
        return {"sent": True}  # gleiche Antwort, egal ob die Adresse existiert

    @app.post("/api/auth/password/reset")
    def password_reset(body: ResetBody, request: Request) -> dict[str, Any]:
        check_rate(f"reset:{client_ip(request)}", 10, 3600)
        limiter.hit(f"reset:{client_ip(request)}")
        fid = TK.redeem(store, body.token, "reset")
        if not fid:
            raise fail(400, "auth.token_invalid")
        store.set_password_hash(fid, hash_secret(body.password))
        # ältere Sitzungen ungültig; wer den Link aus der Mail öffnen konnte, besitzt die Adresse
        store.update_family_settings(fid, {"sessionsFrom": round(time.time(), 3), "emailVerified": True})
        mailer.send("password_changed", store.family(fid)["email"], lang())
        return {"ok": True}

    # ------------------------------------------------------------------ Google-Anmeldung (nur Eltern)
    @app.get("/api/auth/google/config")
    def google_config() -> dict[str, bool]:
        return {"enabled": google is not None}

    @app.get("/api/auth/google/start")
    async def google_start(request: Request, consent: bool = False) -> JSONResponse:
        if google is None:
            raise fail(503, "auth.google_off")
        check_rate(f"gstart:{client_ip(request)}", 30, 3600)
        limiter.hit(f"gstart:{client_ip(request)}")
        nonce = TK.new_token()[:24]
        state = make_token(cfg.secret, f"{nonce}:{int(consent)}", "oauth-state", 600)
        url = await google.authorize_url(f"{base_url(request)}/api/auth/google/callback", state)
        resp = JSONResponse({"url": url})
        resp.set_cookie("ls_oauth", nonce, max_age=600, httponly=True, samesite="lax",
                        secure=base_url(request).startswith("https"), path="/api/auth/google")
        return resp

    @app.get("/api/auth/google/callback")
    async def google_callback(request: Request, code: str = "", state: str = "", error: str = "") -> Any:
        from fastapi.responses import RedirectResponse

        def back(**q: str) -> RedirectResponse:
            frag = "&".join(f"{k}={v}" for k, v in q.items())
            r = RedirectResponse(f"{base_url(request)}/auth/callback#{frag}", status_code=303)
            r.delete_cookie("ls_oauth", path="/api/auth/google")
            return r

        if google is None:
            return back(error="auth.google_off")
        st = read_token(cfg.secret, state)
        nonce, _, consent = (st["f"] if st and st.get("s") == "oauth-state" else "").partition(":")
        if not st or not nonce or not hmac.compare_digest(nonce, request.cookies.get("ls_oauth", "")):
            return back(error="auth.google_failed")
        if error or not code:
            return back(error="auth.google_failed")
        try:
            prof = await google.profile(code, f"{base_url(request)}/api/auth/google/callback")
        except Exception:
            log.exception("Google-Anmeldung fehlgeschlagen")
            return back(error="auth.google_failed")
        if not prof:
            return back(error="auth.google_failed")
        if not prof.verified:
            return back(error="auth.google_unverified")
        row = store.family_by_email(prof.email)
        if row:
            fid = row["id"]
            if not store.family_settings(fid).get("emailVerified"):
                # Schutz vor vorab angelegten Konten: Passwort, das jemand ohne Besitz der Adresse gesetzt hat, wird ungültig
                store.set_password_hash(fid, hash_secret(TK.new_token()))
                store.update_family_settings(fid, {"sessionsFrom": round(time.time(), 3), "emailVerified": True})
        else:
            if consent != "1":
                return back(error="auth.consent_required")
            fid = store.create_family(prof.email, hash_secret(TK.new_token()))
            store.update_family_settings(fid, {"consentVersion": CONSENT_VERSION, "lang": lang(), "emailVerified": True})
        tok = make_token(cfg.secret, fid, "family", FAMILY_TTL)
        return back(token=tok, pin="1" if store.family(fid)["pin_hash"] else "0")

    def family_settings_public(fid: str) -> dict[str, Any]:
        s = store.family_settings(fid)
        return {"aiTutor": s.get("aiTutor", True), "childPaths": s.get("childPaths", True),
                "lang": s.get("lang") or default_lang()}

    def membership_public(fid: str) -> dict[str, Any]:
        m = store.membership(fid)
        now = time.time()
        active_until = max(float(m["promoUntil"]), float(m["paidUntil"]), float(m["storePaidUntil"]))
        return {"plan": "premium" if active_until > now else "free", "active": active_until > now,
                "activeUntil": active_until, "promoUntil": m["promoUntil"], "paidUntil": m["paidUntil"],
                "promoCode": bool(m["promoCode"]), "stripeStatus": m["stripeStatus"], "storeStatus": m["storeStatus"],
                "canManage": bool(m["stripeCustomerId"] and cfg.stripe_secret_key),
                "stripeConfigured": bool(cfg.stripe_secret_key and cfg.stripe_price_id),
                "priceLabel": cfg.membership_price_label or None}

    @app.get("/api/billing/plans")
    def billing_plans() -> dict[str, Any]:
        return {"plans": [{"id": "free", "priceLabel": None},
                           {"id": "premium", "priceLabel": cfg.membership_price_label or None,
                            "stripeConfigured": bool(cfg.stripe_secret_key and cfg.stripe_price_id)}]}

    @app.get("/api/family/membership")
    def family_membership(fid: str = Depends(family_auth)) -> dict[str, Any]:
        return membership_public(fid)

    @app.post("/api/family/membership/redeem")
    def redeem_membership(body: PromoCodeBody, fid: str = Depends(family_auth)) -> dict[str, Any]:
        code = body.code.upper().strip()
        promo = store.promo_code(code)
        now = time.time()
        if not promo or not promo["active"] or (promo["expires_at"] and promo["expires_at"] <= now):
            raise fail(400, "membership.bad_code")
        if store.promo_redemption(fid, code):
            return membership_public(fid)
        until = now + 365 * 86400
        result = store.redeem_promo(fid, code, until)
        if result == "already":
            return membership_public(fid)
        if result == "full":
            raise fail(400, "membership.code_used")
        if result != "applied":
            raise fail(400, "membership.bad_code")
        return membership_public(fid)

    @app.post("/api/family/membership/checkout")
    def membership_checkout(fid: str = Depends(parent_auth)) -> dict[str, str]:
        if not cfg.stripe_secret_key or not cfg.stripe_price_id or not cfg.stripe_success_url or not cfg.stripe_cancel_url:
            raise fail(503, "membership.payment_unconfigured")
        import stripe
        stripe.api_key = cfg.stripe_secret_key
        row = store.family(fid)
        try:
            checkout = stripe.checkout.Session.create(
                mode="subscription",
                line_items=[{"price": cfg.stripe_price_id, "quantity": 1}],
                customer_email=row["email"],
                allow_promotion_codes=True,
                success_url=cfg.stripe_success_url,
                cancel_url=cfg.stripe_cancel_url,
                metadata={"family_id": fid},
                subscription_data={"metadata": {"family_id": fid}},
            )
        except Exception:
            log.exception("Stripe checkout creation failed for family %s", fid)
            raise fail(502, "membership.payment_unavailable")
        return {"url": checkout.url}

    @app.post("/api/billing/webhook")
    async def billing_webhook(request: Request) -> dict[str, bool]:
        if not cfg.stripe_webhook_secret:
            raise HTTPException(503, "Stripe webhook is not configured")
        import stripe
        payload = await request.body()
        signature = request.headers.get("stripe-signature", "")
        try:
            event = stripe.Webhook.construct_event(payload, signature, cfg.stripe_webhook_secret)
        except (ValueError, stripe.error.SignatureVerificationError):
            raise HTTPException(400, "Invalid Stripe webhook")
        obj = event["data"]["object"]
        event_type = event["type"]
        event_id = str(event.get("id") or "")
        if event_id and not store.first_time_event("stripe", event_id):
            return {"received": True}  # wiederholte Zustellung
        family_id = (obj.get("metadata") or {}).get("family_id")
        if not family_id and obj.get("customer"):
            row = store.family_by_stripe_customer(str(obj["customer"]))
            family_id = row["id"] if row else None
        if not family_id and obj.get("subscription"):
            row = store.family_by_stripe_subscription(str(obj["subscription"]))
            family_id = row["id"] if row else None
        if not family_id and event_type.startswith("customer.subscription.") and obj.get("id"):
            row = store.family_by_stripe_subscription(str(obj["id"]))
            family_id = row["id"] if row else None
        update = BR.stripe_event_update(event_type, obj, time.time())
        if family_id and not store.family(family_id):
            log.warning("Stripe-Ereignis %s für unbekannte Familie ignoriert", event_type)  # z. B. gelöschtes Konto; nicht erneut senden lassen
            family_id = None
        if family_id and update:
            try:
                store.upsert_membership(fid=family_id, **update)
            except Exception:
                if event_id:
                    store.forget_event("stripe", event_id)   # Stripe darf es erneut senden
                log.exception("Stripe-Ereignis %s konnte nicht gespeichert werden", event_type)
                raise HTTPException(500, "Could not process event")
        return {"received": True}

    @app.post("/api/family/membership/portal")
    def membership_portal(fid: str = Depends(parent_auth)) -> dict[str, str]:
        m = store.membership(fid)
        if not cfg.stripe_secret_key or not m["stripeCustomerId"]:
            raise fail(503, "membership.payment_unconfigured")
        import stripe
        stripe.api_key = cfg.stripe_secret_key
        try:
            sess = stripe.billing_portal.Session.create(customer=m["stripeCustomerId"],
                                                        return_url=cfg.stripe_success_url or cfg.public_url or "https://example.invalid/")
        except Exception:
            log.exception("Stripe-Portal fehlgeschlagen für Familie %s", fid)
            raise fail(502, "membership.payment_unavailable")
        return {"url": sess.url}

    @app.post("/api/billing/revenuecat")
    async def revenuecat_webhook(request: Request) -> dict[str, bool]:
        """Käufe aus App Store und Google Play über RevenueCat. app_user_id ist die Familien-ID."""
        if not cfg.revenuecat_webhook_auth:
            raise HTTPException(503, "RevenueCat webhook is not configured")
        got = request.headers.get("authorization", "")
        if not hmac.compare_digest(got.encode(), cfg.revenuecat_webhook_auth.encode()):
            raise HTTPException(401, "Unauthorized")
        try:
            ev = (await request.json())["event"]
        except Exception:
            raise HTTPException(400, "Invalid payload")
        event_id = str(ev.get("id") or "")
        if event_id and not store.first_time_event("revenuecat", event_id):
            return {"received": True}
        fid = str(ev.get("app_user_id") or "")
        if fid and store.family(fid):
            update = BR.revenuecat_update(ev, time.time())
            if update:
                store.upsert_membership(fid=fid, **update)
        return {"received": True}

    @app.get("/api/family")
    def family(fid: str = Depends(family_auth)) -> dict[str, Any]:
        row = store.family(fid)
        return {"children": [child_brief(c) for c in store.children(fid)],
                "hasPin": bool(row["pin_hash"]), "email": row["email"], "settings": family_settings_public(fid),
                "emailVerified": bool(store.family_settings(fid).get("emailVerified"))}

    @app.post("/api/family/pin")
    def set_pin(body: PinBody, authorization: Optional[str] = Header(default=None)) -> dict[str, Any]:
        p = _token(authorization)
        row = store.family(p["f"])
        if row["pin_hash"] and p["s"] != "parent":
            raise fail(403, "auth.old_pin_first")
        store.set_pin(p["f"], hash_secret(body.pin))
        return {"token": make_token(cfg.secret, p["f"], "parent", PARENT_TTL)}

    @app.post("/api/family/parent-session")
    def parent_session(body: PinBody, fid: str = Depends(family_auth)) -> dict[str, Any]:
        row = store.family(fid)
        key = f"pin:{fid}"
        # nur 4 bis 6 Ziffern: nach 5 Fehlversuchen 15 Minuten Sperre
        check_rate(key, 5, 900, "auth.pin_locked")
        if not verify_secret(body.pin, row["pin_hash"]):
            limiter.hit(key)
            time.sleep(0.5)
            raise fail(401, "auth.bad_pin")
        limiter.reset(key)
        return {"token": make_token(cfg.secret, fid, "parent", PARENT_TTL), "ttl": PARENT_TTL}

    @app.patch("/api/family/settings")
    def family_settings(body: FamilySettings, fid: str = Depends(parent_auth)) -> dict[str, Any]:
        patch = {k: v for k, v in body.model_dump().items() if v is not None}
        store.update_family_settings(fid, patch)
        return family_settings_public(fid)

    @app.delete("/api/family")
    def delete_family(body: DeleteFamilyBody, fid: str = Depends(parent_auth)) -> dict[str, Any]:
        row = store.family(fid)
        if not verify_secret(body.password, row["pw_hash"]):
            raise fail(401, "auth.bad_password")
        for c in store.children(fid):
            for p in store.paths(c["id"]):
                content.remove_path(p["id"])
        store.delete_family(fid)
        return {"deleted": True}

    @app.post("/api/family/children")
    def add_child(body: ChildBody, fid: str = Depends(parent_auth)) -> dict[str, Any]:
        if len(store.children(fid)) >= 6:
            raise fail(400, "child.max")
        settings = {"subjects": body.subjects or [], "dailyGoal": 10, "dailyMinutes": 30,
                    "lang": body.lang or lang(), **clean_profile(body.state, body.school)}
        cid = store.add_child(fid, body.nickname.strip(), body.avatar, body.grade, settings)
        return store.child(cid)

    @app.patch("/api/family/children/{cid}")
    def patch_child(cid: str, body: ChildPatch, fid: str = Depends(parent_auth)) -> dict[str, Any]:
        own_child(cid, fid)
        settings: dict[str, Any] = {}
        for k in ("subjects", "dailyGoal", "dailyMinutes", "vocabDaily", "lang"):
            v = getattr(body, k)
            if v is not None:
                settings[k] = v
        if body.vocabBook is not None:
            if body.vocabBook not in vocab.books:
                raise fail(400, "vocab.no_book")
            settings["vocabBook"] = body.vocabBook
        settings.update(clean_profile(body.state, body.school))
        store.update_child(cid, nickname=body.nickname, avatar=body.avatar, grade=body.grade,
                           settings=settings or None)
        return store.child(cid)

    @app.delete("/api/family/children/{cid}")
    def delete_child(cid: str, fid: str = Depends(parent_auth)) -> dict[str, Any]:
        own_child(cid, fid)
        for p in store.paths(cid):
            content.remove_path(p["id"])
        store.delete_child(cid)
        return {"deleted": True}

    @app.get("/api/family/children/{cid}/export")
    def export_child(cid: str, fid: str = Depends(parent_auth)) -> JSONResponse:
        own_child(cid, fid)
        return JSONResponse(store.export_child(cid),
                            headers={"Content-Disposition": f'attachment; filename="lernself-{cid[:8]}.json"'})

    @app.get("/api/family/export")
    def export_family(fid: str = Depends(parent_auth)) -> JSONResponse:
        # Art. 15 und 20 DSGVO: Eltern bekommen jederzeit eine Kopie aller Daten der Familie
        row = store.family(fid)
        data = {"exportedAt": time.time(), "family": {"email": row["email"], "createdAt": row["created_at"],
                                                      "consentAt": row["consent_at"],
                                                      "settings": store.family_settings(fid)},
                "children": [store.export_child(c["id"]) for c in store.children(fid)]}
        return JSONResponse(data, headers={"Content-Disposition": 'attachment; filename="lernself-family.json"'})

    # ------------------------------------------------------------------ Kursverzeichnis (öffentlich)
    @app.get("/api/subjects")
    def subjects() -> list[dict[str, Any]]:
        return content.subjects()

    @app.get("/api/subjects/{subject}/grades/{grade}")
    def grade_units(subject: str, grade: int) -> dict[str, Any]:
        units = content.volumes(subject, grade)
        return {"subject": subject, "grade": grade, "gradeLabel": grade_label(grade),
                "units": [{**u, "topics": [{"id": t, "name": content.topics[t].name} for t in u["topics"]]}
                          for u in units]}

    @app.get("/api/topics/search")
    def search(q: str, subject: Optional[str] = None) -> list[dict[str, Any]]:
        return [t.public() for t in content.search(q, subject)]

    @app.get("/api/topics/{tid}")
    def topic(tid: str) -> dict[str, Any]:
        topic_or_404(tid)
        return content.topic_detail(tid)

    # für DeepTutor-Plugins und andere Werkzeuge, mit Musterlösungen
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

    # ------------------------------------------------------------------ Kind: Start und Karte
    def streak(cid: str) -> int:
        days = set(store.active_days(cid))
        n, d = 0, date.today()
        if d.isoformat() not in days:
            d -= timedelta(days=1)
        while d.isoformat() in days:
            n += 1
            d -= timedelta(days=1)
        return n

    # ------------------------------------------------------------------ Belohnungen (Regeln in rewards.py)
    def reward_stats(cid: str) -> RW.Stats:
        states = store.states(cid)
        mastered_ids = {t for t, st in states.items() if st.p >= M.MASTERED and content.visible(t, cid)}
        units: dict[tuple, list[bool]] = {}
        grades: dict[tuple, list[bool]] = {}
        for t in content.topics.values():
            if not content.visible(t.id, cid) or not content.testable(t.id):
                continue
            done = t.id in mastered_ids
            units.setdefault((t.subject, t.grade, t.unit), []).append(done)
            grades.setdefault((t.subject, t.grade), []).append(done)
        return RW.Stats(
            mastered_topics=len(mastered_ids),
            diagnoses_done=sum(1 for d in store.diagnoses(cid) if d["done"]),
            units_mastered=sum(1 for v in units.values() if len(v) >= 2 and all(v)),
            grades_mastered=sum(1 for v in grades.values() if len(v) >= 5 and all(v)),
            streak_days=streak(cid),
            words_learned=sum(1 for v in store.vocab_states(cid).values() if v.reps > 0),
        )

    def reward_summary(cid: str, new_medals: Optional[list[str]] = None, gained: int = 0,
                       flower: bool = False, level_before: Optional[int] = None) -> dict[str, Any]:
        xp = store.reward_total(cid, "xp")
        lp = RW.level_progress(xp)
        return {"xp": xp, "gained": gained, "level": lp["level"], "levelProgress": lp,
                "levelUp": level_before is not None and lp["level"] > level_before,
                "flowers": store.reward_total(cid, "flower"), "flowerEarned": flower,
                "newMedals": new_medals or []}

    def check_medals(cid: str) -> list[str]:
        stats = reward_stats(cid)
        return [m for m in RW.earned_medals(stats) if store.grant_medal(cid, m)]

    def diag_fix_list(cid: str) -> list[str]:
        ids: list[str] = []
        seen_subjects = set()
        for d in store.diagnoses(cid):
            if not d["done"] or d["subject"] in seen_subjects:
                continue
            seen_subjects.add(d["subject"])
            ids += [p["id"] for p in diag.summarize(content, d["state"])["path"]]
        return [i for i in dict.fromkeys(ids) if content.visible(i, cid)]

    def minutes_today(cid: str) -> int:
        today = time.mktime(date.today().timetuple())
        return round(store.active_seconds(cid, since=today) / 60)

    def check_time_limit(child: dict[str, Any]) -> None:
        limit = int(child["settings"].get("dailyMinutes") or 0)
        if limit and minutes_today(child["id"]) >= limit:
            raise fail(423, "time.up")

    def vocab_daily(child: dict[str, Any]) -> int:
        v = child["settings"].get("vocabDaily")
        return 10 if v is None else int(v)

    def vocab_brief(child: dict[str, Any]) -> Optional[dict[str, Any]]:
        book = vocab.book_for(child)
        if not book:
            return None
        o = vocab.overview(book, store.vocab_states(child["id"]), vocab_daily(child))
        return {"book": book.public()["name"], **o["today"], "learned": o["totals"]["learned"]}

    def path_ids(pid: str) -> list[str]:
        return content.topo_sort(content.paths.get(pid, []))

    def path_brief(p: dict[str, Any], states: Optional[dict[str, M.TopicState]] = None) -> dict[str, Any]:
        ids = content.paths.get(p["id"], [])
        mastered = sum(1 for t in ids if states and states.get(t) and states[t].p >= 0.8)
        err = p["error"]
        return {"id": p["id"], "title": p["title"] or p["goal"][:60], "goal": p["goal"], "subject": p["subject"],
                "subjectName": subject_name(p["subject"]), "grade": p["grade"], "gradeLabel": grade_label(p["grade"]),
                "lang": p["lang"], "status": p["status"], "stage": p["stage"], "done": p["done"],
                "total": p["total"], "error": tr(err) if err else "", "errorCode": err,
                "createdAt": p["createdAt"], "createdBy": p["createdBy"],
                "topicCount": len(ids), "mastered": mastered}

    def ready_paths(cid: str) -> list[dict[str, Any]]:
        return [p for p in store.paths(cid) if p["status"] == "ready" and p["id"] in content.paths]

    @app.get("/api/children/{cid}/home")
    def home(cid: str, fid: str = Depends(family_auth)) -> dict[str, Any]:
        child = own_child(cid, fid)
        subs = child_subjects(child)
        states = store.states(cid)
        rp = ready_paths(cid)
        plan = M.daily_plan(content, states, grade=child["grade"], subjects=subs, path=diag_fix_list(cid),
                            viewer=cid, learning_paths=[(p["title"], path_ids(p["id"])) for p in rp[:3]])
        today = time.mktime(date.today().timetuple())
        done_today = [a for a in store.attempts(cid, since=today) if a["context"] != "diagnosis"]
        mastered = sum(1 for s in states.values() if s.p >= M.MASTERED and content.visible(s.topic, cid))
        subject_list = []
        for s in content.subjects():
            if s["id"] not in subs:
                continue
            in_grade = [t for t in content.topics.values()
                        if t.subject == s["id"] and t.grade == child["grade"] and not t.owner]
            got = sum(1 for t in in_grade if states.get(t.id) and states[t.id].p >= 0.8)
            subject_list.append({**s, "gradeTopics": len(in_grade), "gradeMastered": got})
        all_paths = store.paths(cid)
        return {
            "child": child_brief(child),
            "gradeLabel": grade_label(child["grade"]),
            "plan": plan, "streak": streak(cid), "mastered": mastered,
            "todayCount": len(done_today), "todayCorrect": sum(1 for a in done_today if a["correct"]),
            "dailyGoal": child["settings"].get("dailyGoal", 10),
            "minutesToday": minutes_today(cid),
            "dailyMinutes": child["settings"].get("dailyMinutes", 0),
            "stars": sum(M.stars(s.p) for s in states.values()),
            "subjects": subject_list,
            "diagnosed": sorted({d["subject"] for d in store.diagnoses(cid) if d["done"]}),
            "vocab": vocab_brief(child),
            "paths": [path_brief(p, states) for p in all_paths[:6]],
            "canCreatePaths": completer is not None and store.family_settings(fid).get("aiTutor", True)
                              and store.family_settings(fid).get("childPaths", True),
        }

    def units_payload(cid: str, units: list[dict[str, Any]]) -> list[dict[str, Any]]:
        ids = [t for u in units for t in u["topics"]]
        states = store.states(cid, ids)
        out = []
        for u in units:
            topics = []
            for t in u["topics"]:
                st = states.get(t)
                topic = content.topics[t]
                topics.append({"id": t, "name": topic.name, "stars": M.stars(st.p) if st else 0,
                               "p": round(st.p, 2) if st else None, "testable": content.testable(t),
                               "grade": topic.grade, "gradeLabel": grade_label(topic.grade)})
            out.append({"unit": u["unit"], "term": u["term"], "topics": topics})
        return out

    @app.get("/api/children/{cid}/map/{subject}/{grade}")
    def subject_map(cid: str, subject: str, grade: int, fid: str = Depends(family_auth)) -> dict[str, Any]:
        own_child(cid, fid)
        return {"subject": subject, "grade": grade, "gradeLabel": grade_label(grade),
                "units": units_payload(cid, content.volumes(subject, grade))}

    # ------------------------------------------------------------------ KI-Lernpfade
    def own_path(cid: str, pid: str) -> dict[str, Any]:
        p = store.get_path(pid)
        if not p or p["childId"] != cid:
            raise fail(404, "paths.not_found")
        return p

    def path_detail(cid: str, p: dict[str, Any]) -> dict[str, Any]:
        states = store.states(cid, content.paths.get(p["id"], []))
        out = path_brief(p, states)
        out["description"] = p["description"]
        out["units"] = units_payload(cid, content.path_units(p["id"])) if p["id"] in content.paths else []
        out["diagnosed"] = any(d["subject"] == f"path:{p['id']}" and d["done"] for d in store.diagnoses(cid))
        return out

    async def run_path(pid: str) -> None:
        p = store.get_path(pid)
        if not p or completer is None:
            return
        spec = PathSpec(subject=p["subject"], grade=p["grade"], goal=p["goal"], lang=p["lang"],
                        school=p["spec"].get("school", ""), state=p["spec"].get("state", ""),
                        basics=bool(p["spec"].get("basics", True)))

        def progress(stage: str, done: int, total: int) -> None:
            store.update_path(pid, status="generating", stage=stage, done=done, total=total)

        with use_lang(p["lang"]):
            try:
                data = await generate_path(completer, spec, pid, progress)
                content.add_path(pid, p["childId"], data["topics"], data["edges"], data["questions"])
                store.update_path(pid, status="ready", stage="done", title=data["title"],
                                  description=data["description"], data=json.dumps(data, ensure_ascii=False),
                                  error="", done=len(data["topics"]), total=len(data["topics"]))
                log.info("Lernpfad %s fertig: %d Themen, %d Aufgaben", pid, len(data["topics"]),
                         len(data["questions"]))
            except asyncio.CancelledError:
                store.update_path(pid, status="failed", error="paths.interrupted")
                raise
            except GenerationError as e:
                log.warning("Lernpfad %s fehlgeschlagen: %s %s", pid, e.code, e.detail)
                store.update_path(pid, status="failed", error=e.code)
            except Exception:
                log.exception("Lernpfad %s fehlgeschlagen", pid)
                store.update_path(pid, status="failed", error="paths.failed")

    def start_job(pid: str) -> None:
        task = asyncio.get_running_loop().create_task(run_path(pid))
        jobs.add(task)
        task.add_done_callback(jobs.discard)

    @app.get("/api/children/{cid}/paths")
    def list_paths(cid: str, fid: str = Depends(family_auth)) -> list[dict[str, Any]]:
        own_child(cid, fid)
        states = store.states(cid)
        return [path_brief(p, states) for p in store.paths(cid)]

    @app.post("/api/children/{cid}/paths")
    async def create_path(cid: str, body: PathBody, authorization: Optional[str] = Header(default=None)) -> dict[str, Any]:
        tok = _token(authorization)
        fid = tok["f"]
        child = own_child(cid, fid)
        fam = store.family_settings(fid)
        if completer is None:
            raise fail(503, "paths.disabled")
        if not fam.get("aiTutor", True):
            raise fail(403, "paths.ai_off")
        if tok["s"] != "parent" and not fam.get("childPaths", True):
            raise fail(403, "paths.child_not_allowed")
        if body.subject not in SUBJECTS:
            raise fail(400, "child.bad_value", field="subject")
        goal = re.sub(r"\s+", " ", body.goal).strip()
        if len(goal) < 3:
            raise fail(400, "paths.goal_short")
        chk = check_child_message(goal)
        if not chk.ok:
            raise HTTPException(400, {"code": f"safety.{chk.flag}", "message": chk.reply})
        if store.paths_created_since(cid, day_start()) >= cfg.paths_per_day:
            raise fail(429, "paths.daily_limit")
        if len(store.paths(cid)) >= cfg.paths_max:
            raise fail(400, "paths.max", n=cfg.paths_max)
        s = child["settings"]
        plang = s.get("lang") or lang()
        spec = {"school": s.get("school", ""), "state": s.get("state", ""), "basics": body.basics}
        pid = store.create_path(cid, body.subject, body.grade or child["grade"], plang, goal, spec,
                                "parent" if tok["s"] == "parent" else "child")
        store.update_path(pid, backend=completer.name)
        start_job(pid)
        return path_brief(store.get_path(pid))

    @app.get("/api/children/{cid}/paths/{pid}")
    def get_path(cid: str, pid: str, fid: str = Depends(family_auth)) -> dict[str, Any]:
        own_child(cid, fid)
        return path_detail(cid, own_path(cid, pid))

    @app.post("/api/children/{cid}/paths/{pid}/retry")
    async def retry_path(cid: str, pid: str, fid: str = Depends(family_auth)) -> dict[str, Any]:
        own_child(cid, fid)
        p = own_path(cid, pid)
        if completer is None:
            raise fail(503, "paths.disabled")
        if p["status"] != "failed":
            return path_brief(p)
        if store.paths_created_since(cid, day_start()) >= cfg.paths_per_day + 3:
            raise fail(429, "paths.daily_limit")
        store.update_path(pid, status="queued", error="", stage="", done=0, total=0)
        start_job(pid)
        return path_brief(store.get_path(pid))

    @app.delete("/api/children/{cid}/paths/{pid}")
    def delete_path(cid: str, pid: str, fid: str = Depends(family_auth)) -> dict[str, Any]:
        own_child(cid, fid)
        own_path(cid, pid)
        content.remove_path(pid)
        store.delete_path(pid)
        return {"deleted": True}

    # ------------------------------------------------------------------ Einstufungstest
    def diag_payload(state: dict[str, Any]) -> dict[str, Any]:
        item = diag.next_item(content, state)
        if item:
            q = item["question"]
            t = content.topics[item["topic"]]
            return {"id": state["id"], "done": False, "progress": {"asked": len(state["log"]), "budget": state["budget"]},
                    "item": {"question": q.for_learner(), "attempt": item["attempt"],
                             "topic": {"id": t.id, "name": t.name, "gradeLabel": grade_label(t.grade)}}}
        return {"id": state["id"], "done": True, "summary": diag.summarize(content, state)}

    def diag_alive(state: dict[str, Any]) -> bool:
        """Ein Test zu einem gelöschten Lernpfad kann nicht weiterlaufen."""
        return all(t in content.topics for t in state.get("order", []))

    @app.post("/api/children/{cid}/diagnoses")
    def start_diagnosis(cid: str, body: DiagnosisBody, fid: str = Depends(family_auth)) -> dict[str, Any]:
        check_time_limit(own_child(cid, fid))
        subject = body.subject
        if body.path:
            p = own_path(cid, body.path)
            if p["status"] != "ready" or p["id"] not in content.paths:
                raise fail(409, "paths.not_ready")
            targets = path_ids(p["id"])
            mode = "path"   # jeden Wissenspunkt des Lernpfads einzeln prüfen
            title, subject = p["title"], f"path:{p['id']}"
        elif body.topics:
            targets = [t for t in body.topics if content.visible(t, cid)]
            mode = "target"
            title = ", ".join(content.topics[t].name for t in targets[:2])
        else:
            units = content.volumes(body.subject, body.grade)
            if body.unit:
                units = [u for u in units if u["unit"] == body.unit]
            targets = [t for u in units for t in u["topics"]]
            mode = "screen" if len(targets) > 6 else "target"
            title = body.unit or tr("diag.whole_grade", grade=grade_label(body.grade))
        targets = [t for t in targets if content.visible(t, cid)]
        if not targets:
            raise fail(404, "diag.empty_scope")
        known = {tid: s.p for tid, s in store.states(cid).items() if s.attempts >= 3}
        try:
            state = diag.create(content, targets, mode=mode, known=known)
        except ValueError:
            raise fail(400, "diag.empty_scope")
        payload = diag_payload(state)
        store.save_diagnosis(cid, subject, title, state)
        return payload

    def diag_title(d: dict[str, Any]) -> str:
        return d["title"]

    @app.get("/api/children/{cid}/diagnoses")
    def list_diagnoses(cid: str, fid: str = Depends(family_auth)) -> list[dict[str, Any]]:
        own_child(cid, fid)
        out = []
        for d in store.diagnoses(cid):
            if not diag_alive(d["state"]):
                continue
            s = diag.summarize(content, d["state"])
            out.append({"id": d["id"], "subject": d["subject"], "title": diag_title(d), "done": d["done"],
                        "createdAt": d["createdAt"], "asked": s["asked"], "roots": s["roots"][:3],
                        "counts": s["counts"]})
        return out

    def own_diagnosis(cid: str, did: str) -> dict[str, Any]:
        d = store.diagnosis(did)
        if not d or d["childId"] != cid or not diag_alive(d["state"]):
            raise fail(404, "diag.not_found")
        return d

    @app.get("/api/children/{cid}/diagnoses/{did}")
    def get_diagnosis(cid: str, did: str, fid: str = Depends(family_auth)) -> dict[str, Any]:
        own_child(cid, fid)
        d = own_diagnosis(cid, did)
        payload = diag_payload(d["state"])
        store.save_diagnosis(cid, d["subject"], d["title"], d["state"])
        if d["subject"].startswith("path:"):
            payload["path"] = d["subject"][5:]
        return payload

    @app.post("/api/children/{cid}/diagnoses/{did}/answer")
    def answer_diagnosis(cid: str, did: str, body: AnswerBody, fid: str = Depends(family_auth)) -> dict[str, Any]:
        own_child(cid, fid)
        d = own_diagnosis(cid, did)
        state = d["state"]
        cur = state.get("current")
        if not cur or cur["q"] != body.questionId:
            # doppelt abgeschickt oder veraltete Seite: aktuellen Stand zurückgeben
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
        if d["subject"].startswith("path:"):
            payload["path"] = d["subject"][5:]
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

    # ------------------------------------------------------------------ Lernen und Üben
    @app.get("/api/children/{cid}/topics/{tid}")
    def child_topic(cid: str, tid: str, fid: str = Depends(family_auth)) -> dict[str, Any]:
        own_child(cid, fid)
        topic_or_404(tid, cid)
        d = content.topic_detail(tid)
        states = store.states(cid, [tid] + [p["id"] for p in d["prerequisites"]])
        st = states.get(tid)
        d["state"] = st.public() if st else {"topic": tid, "p": None, "stars": 0, "attempts": 0}
        for p in d["prerequisites"]:
            ps = states.get(p["id"])
            p["stars"] = M.stars(ps.p) if ps else 0
        if d.get("path"):
            pp = store.get_path(d["path"])
            d["pathTitle"] = pp["title"] if pp else ""
        return d

    @app.put("/api/children/{cid}/style")
    def set_style(cid: str, body: StyleBody, fid: str = Depends(family_auth)) -> dict[str, Any]:
        child = own_child(cid, fid)
        if not TH.is_valid(child["grade"], body.style):
            raise fail(400, "style.invalid")
        store.update_child(cid, settings={"style": body.style})
        return TH.theme_info(child["grade"], body.style)

    @app.get("/api/children/{cid}/rewards")
    def rewards(cid: str, fid: str = Depends(family_auth)) -> dict[str, Any]:
        own_child(cid, fid)
        stats = reward_stats(cid)
        got = store.medals(cid)
        medals = [{"id": m.id, "tier": m.tier, "earned": m.id in got, "earnedAt": got.get(m.id),
                   "progress": RW.medal_progress(m, stats)} for m in RW.MEDALS]
        return {**reward_summary(cid), "medals": medals, "streak": stats.streak_days,
                "stage": RW.stage_for_grade(store.child(cid)["grade"])}

    @app.post("/api/children/{cid}/practice/{tid}/next")
    def next_practice(cid: str, tid: str, fid: str = Depends(family_auth)) -> dict[str, Any]:
        child = own_child(cid, fid)
        topic_or_404(tid, cid)
        check_time_limit(child)
        st = store.states(cid, [tid]).get(tid)
        recent = store.recent_questions(cid, tid, limit=max(2, len(content.by_topic.get(tid, [])) - 1))
        q = M.pick_practice(content, tid, st.p if st else 0.3, recent, rnd_key=int(time.time()))
        if not q:
            raise fail(404, "question.none")
        return {"question": q.for_learner()}

    @app.get("/api/children/{cid}/questions/{qid}/reveal")
    def reveal_self_check(cid: str, qid: str, fid: str = Depends(family_auth)) -> dict[str, Any]:
        # nur für offene Aufgaben (Kind vergleicht selbst); alle anderen erst nach der Antwort
        own_child(cid, fid)
        q = question_or_404(qid, cid)
        if q.type != "self":
            raise fail(403, "question.answer_first")
        return q.reveal()

    @app.post("/api/children/{cid}/attempts")
    def attempt(cid: str, body: AttemptBody, fid: str = Depends(family_auth)) -> dict[str, Any]:
        own_child(cid, fid)
        q = question_or_404(body.questionId, cid)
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
        msgs = tr("praise") if ok else tr("comfort")
        level_before = RW.level_for(store.reward_total(cid, "xp"))
        row_n = RW.correct_in_row(store.recent_results(cid, 5))
        gained = RW.xp_for_answer(ok, q.type == "self", row_n)
        attempt_ref = f"a:{store.attempt_count(cid)}"
        store.award(cid, "xp", gained, attempt_ref)
        flower = False
        if body.context in ("practice", "review") and not body.skip:
            cnt = store.practice_count_today(cid)
            if RW.round_completed(cnt):
                flower = store.award(cid, "flower", 1, f"round:{date.today().isoformat()}:{cnt}")
        new_medals = check_medals(cid)
        out: dict[str, Any] = {
            "correct": ok, "reason": reason, "reveal": q.reveal(), "state": st.public(),
            "starsBefore": before, "starsAfter": after, "message": msgs[n % len(msgs)],
            "reward": reward_summary(cid, new_medals, gained, flower, level_before),
        }
        if not ok and st.attempts >= 3 and st.p < 0.25:
            pre_states = store.states(cid, [p for p, _ in content.prereqs.get(q.topic, [])])
            weak_pre = sorted(content.prereqs.get(q.topic, []),
                              key=lambda x: pre_states[x[0]].p if x[0] in pre_states else 0.5)
            if weak_pre:
                p = weak_pre[0][0]
                out["suggest"] = {"id": p, "name": content.topics[p].name,
                                  "text": tr("practice.suggest", name=content.topics[p].name)}
        return out

    # ------------------------------------------------------------------ KI-Tutor
    @app.post("/api/children/{cid}/tutor")
    async def tutor_route(cid: str, body: TutorBody, fid: str = Depends(family_auth)) -> StreamingResponse:
        child = own_child(cid, fid)
        topic_or_404(body.topicId, cid)
        check_rate(f"tutor:{cid}", 12, 60, "tutor.busy")
        limiter.hit(f"tutor:{cid}")
        if store.tutor_count_today(cid) >= cfg.tutor_daily_limit:
            raise fail(429, "tutor.daily_limit")
        detail = content.topic_detail(body.topicId)
        qinfo = None
        q = content.questions.get(body.questionId or "")
        if q and q.topic == body.topicId:
            qinfo = {**q.for_learner(), **q.reveal()}
        ai_enabled = store.family_settings(fid).get("aiTutor", True)
        req = TutorRequest(mode=body.mode, child_id=cid, grade_label=grade_label(child["grade"]),
                           topic=detail, message=body.message, question=qinfo, child_answer=body.answer[:200],
                           tries=body.tries, history=body.history[-6:], session_key=f"{cid}:{body.topicId}:{lang()}",
                           lang=lang(), school=school_text(child))
        child_text = body.message if body.mode == "chat" else f"[{body.mode}]"
        store.log_tutor(cid, body.topicId, "child", child_text)
        current = lang()

        async def events():
            reply, flag = [], ""
            with use_lang(current):
                async for ev in tutor_service.run(req, ai_enabled=ai_enabled):
                    if ev["type"] in ("delta", "blocked", "notice"):
                        reply.append(ev["text"])
                    if ev["type"] == "blocked":
                        flag = ev.get("flag", "")
                    yield f"data: {json.dumps(ev, ensure_ascii=False)}\n\n"
            store.log_tutor(cid, body.topicId, "tutor", "".join(reply), flagged=bool(flag))

        return StreamingResponse(events(), media_type="text/event-stream",
                                 headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})

    # ------------------------------------------------------------------ Meldungen
    # KI-Antworten, KI-Aufgaben und Aufgabenfehler lassen sich direkt in der App melden
    # (Google Play: Richtlinie zu KI-generierten Inhalten). Der Betreiber sieht sie mit `python -m lernself reports`.
    @app.post("/api/children/{cid}/reports")
    def report(cid: str, body: ReportBody, fid: str = Depends(family_auth)) -> dict[str, Any]:
        own_child(cid, fid)
        check_rate(f"report:{cid}", 10, 600)
        if store.reports_count_since(cid, time.time() - 86400) >= 50:
            raise fail(429, "rate.limited")
        rid = store.add_report(fid, cid, body.kind, body.ref, body.reason, body.excerpt.strip(), lang())
        log.info("Meldung %s (%s, %s) zu %s", rid, body.kind, body.reason, body.ref or "-")
        return {"ok": True, "id": rid}

    # ------------------------------------------------------------------ Vokabeln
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
            raise fail(404, "vocab.none")
        return vocab.build_session(book, store.vocab_states(cid), vocab_daily(child), seed=f"{cid}:{day_start()}")

    @app.post("/api/children/{cid}/vocab/review")
    def vocab_review(cid: str, body: VocabReviewBody, fid: str = Depends(family_auth)) -> dict[str, Any]:
        own_child(cid, fid)
        if body.wordId not in vocab.words:
            raise fail(404, "vocab.no_word")
        check_rate(f"vocab:{cid}", 120, 60, "vocab.too_fast")
        limiter.hit(f"vocab:{cid}")
        st = store.vocab_states(cid).get(body.wordId)
        st = apply_result(st, body.wordId, body.result)
        store.save_vocab(cid, st, body.result, body.mode, body.kind)
        level_before = RW.level_for(store.reward_total(cid, "xp"))
        gained = RW.XP_WORD if body.result in ("good", "hard") else RW.XP_EFFORT
        store.award(cid, "xp", gained, f"v:{body.wordId}:{st.reps}")
        return {"state": st.public(), "reward": reward_summary(cid, check_medals(cid), gained, False, level_before)}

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
            raise fail(400, "vocab.bad_list")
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

    # ------------------------------------------------------------------ Elternbericht
    @app.get("/api/family/children/{cid}/report")
    def report(cid: str, fid: str = Depends(parent_auth)) -> dict[str, Any]:
        child = own_child(cid, fid)
        states = {k: v for k, v in store.states(cid).items() if content.visible(k, cid)}
        week = time.time() - 7 * 86400
        attempts = store.attempts(cid, since=week, limit=5000)
        subject_ids = [s["id"] for s in content.subjects()]
        for st in states.values():
            sid = content.topics[st.topic].subject
            if sid not in subject_ids:
                subject_ids.append(sid)
        by_subject: dict[str, dict[str, Any]] = {}
        for sid in subject_ids:
            ts = [st for st in states.values() if content.topics[st.topic].subject == sid]
            if not ts and sid not in child_subjects(child):
                continue
            by_subject[sid] = {
                "name": subject_name(sid), "practiced": len(ts),
                "mastered": sum(1 for x in ts if x.p >= M.MASTERED),
                "learning": sum(1 for x in ts if 0.55 <= x.p < M.MASTERED),
                "weak": sum(1 for x in ts if x.p < 0.55 and x.attempts > 0),
            }
        weak = sorted((st for st in states.values() if st.attempts > 0 and st.p < 0.55), key=lambda x: x.p)[:12]
        daily: dict[str, dict[str, int]] = {}
        for a in attempts:
            day = date.fromtimestamp(a["created_at"]).isoformat()
            d = daily.setdefault(day, {"total": 0, "correct": 0})
            d["total"] += 1
            d["correct"] += int(bool(a["correct"]))
        tutor_log = store.tutor_log(cid, limit=120)
        all_states = store.states(cid)
        return {
            "child": child_brief(child),
            "gradeLabel": grade_label(child["grade"]), "settings": child["settings"],
            "schoolText": school_text(child),
            "subjects": by_subject,
            "weak": [{"id": w.topic, "name": content.topics[w.topic].name, "p": round(w.p, 2),
                      "attempts": w.attempts, "path": content.topics[w.topic].path_id or None,
                      "gradeLabel": grade_label(content.topics[w.topic].grade)} for w in weak],
            "week": [{"day": k, **v} for k, v in sorted(daily.items())],
            "weekTotal": len(attempts), "weekCorrect": sum(1 for a in attempts if a["correct"]),
            "streak": streak(cid),
            "minutesToday": minutes_today(cid),
            "diagnoses": list_diagnoses(cid, fid),
            "tutor": {"flagged": [t for t in tutor_log if t["flagged"]][:20], "recent": tutor_log[:40],
                      "today": store.tutor_count_today(cid), "limit": cfg.tutor_daily_limit},
            "vocab": vocab_report(cid, child),
            "paths": [path_brief(p, all_states) for p in store.paths(cid)],
        }

    # ------------------------------------------------------------------ Web-App (ein Container)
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
