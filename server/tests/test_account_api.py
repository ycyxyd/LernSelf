"""Integrationstests M5: E-Mail bestätigen, Passwort zurücksetzen, Google-Anmeldung."""
import re
import sqlite3
from urllib.parse import parse_qs, urlparse

import pytest
from fastapi.testclient import TestClient

from lernself.api import create_app
from lernself.google_login import GoogleProfile
from lernself.mailer import Mailer

from conftest import make_settings


class FakeGoogle:
    def __init__(self):
        self.profile_result = GoogleProfile("eltern@example.de", True)

    async def authorize_url(self, redirect_uri, state):
        return f"https://accounts.google.test/auth?redirect_uri={redirect_uri}&state={state}"

    async def profile(self, code, redirect_uri):
        return None if code == "bad" else self.profile_result


@pytest.fixture()
def env(tmp_path):
    cfg = make_settings(tmp_path, commercial=True)
    cfg.public_url = "https://lernself.test"
    mailer = Mailer(backend="outbox")
    google = FakeGoogle()
    with TestClient(create_app(cfg, mailer=mailer, google=google), follow_redirects=False) as c:
        yield c, mailer, google, cfg


def register(c, email="mama@example.de", pw="geheim-123"):
    r = c.post("/api/auth/register", json={"email": email, "password": pw, "consent": True})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


def link_token(mail):
    return parse_qs(urlparse(re.search(r"https://\S+", mail.text).group(0)).query)["token"][0]


# ------------------------------------------------------------------ E-Mail bestätigen
def test_register_sends_verification_mail_and_account_starts_unverified(env):
    c, mailer, *_ = env
    h = register(c)
    assert len(mailer.outbox) == 1 and mailer.outbox[0].to == "mama@example.de"
    assert "https://lernself.test/verify-email?token=" in mailer.outbox[0].text
    assert c.get("/api/family", headers=h).json()["emailVerified"] is False


def test_verification_link_works_once(env):
    c, mailer, *_ = env
    h = register(c)
    tok = link_token(mailer.outbox[0])
    assert c.post("/api/auth/verify", json={"token": tok}).json() == {"verified": True}
    assert c.get("/api/family", headers=h).json()["emailVerified"] is True
    assert c.post("/api/auth/verify", json={"token": tok}).status_code == 400


def test_invalid_verification_token_is_rejected(env):
    c, *_ = env
    r = c.post("/api/auth/verify", json={"token": "nope"})
    assert r.status_code == 400 and r.json()["detail"]["code"] == "auth.token_invalid"


def test_resend_replaces_old_link(env):
    c, mailer, *_ = env
    h = register(c)
    first = link_token(mailer.outbox[0])
    assert c.post("/api/auth/verify/send", headers=h).json()["sent"] is True
    second = link_token(mailer.outbox[1])
    assert c.post("/api/auth/verify", json={"token": first}).status_code == 400
    assert c.post("/api/auth/verify", json={"token": second}).status_code == 200


def test_resend_after_verified_sends_nothing(env):
    c, mailer, *_ = env
    h = register(c)
    c.post("/api/auth/verify", json={"token": link_token(mailer.outbox[0])})
    r = c.post("/api/auth/verify/send", headers=h).json()
    assert r == {"sent": False, "verified": True} and len(mailer.outbox) == 1


def test_expired_verification_token_is_rejected(env):
    c, mailer, _, cfg = env
    register(c)
    tok = link_token(mailer.outbox[0])
    db = sqlite3.connect(cfg.db_path)
    db.execute("UPDATE auth_tokens SET expires_at=1"); db.commit(); db.close()
    assert c.post("/api/auth/verify", json={"token": tok}).status_code == 400


def test_verify_token_cannot_be_used_as_reset_token(env):
    c, mailer, *_ = env
    register(c)
    tok = link_token(mailer.outbox[0])
    assert c.post("/api/auth/password/reset", json={"token": tok, "password": "neues-pass-1"}).status_code == 400


# ------------------------------------------------------------------ Passwort zurücksetzen
def test_forgot_answers_the_same_for_unknown_address_and_sends_no_mail(env):
    c, mailer, *_ = env
    r = c.post("/api/auth/password/forgot", json={"email": "keiner@example.de"})
    assert r.status_code == 200 and r.json() == {"sent": True} and mailer.outbox == []


def test_reset_flow_changes_password_and_ends_old_sessions(env):
    c, mailer, *_ = env
    old = register(c)
    c.post("/api/auth/password/forgot", json={"email": "Mama@Example.de"})
    mail = mailer.outbox[-1]
    assert "reset-password?token=" in mail.text
    tok = link_token(mail)
    assert c.post("/api/auth/password/reset", json={"token": tok, "password": "neues-pass-1"}).json() == {"ok": True}
    assert mailer.outbox[-1].subject.startswith("Dein Passwort")
    assert c.post("/api/auth/login", json={"email": "mama@example.de", "password": "geheim-123"}).status_code == 401
    ok = c.post("/api/auth/login", json={"email": "mama@example.de", "password": "neues-pass-1"})
    assert ok.status_code == 200
    assert c.get("/api/family", headers=old).status_code == 401           # alte Sitzung beendet
    new = {"Authorization": f"Bearer {ok.json()['token']}"}
    assert c.get("/api/family", headers=new).status_code == 200            # neue Sitzung gilt
    assert c.get("/api/family", headers=new).json()["emailVerified"] is True


def test_reset_token_works_once(env):
    c, mailer, *_ = env
    register(c)
    c.post("/api/auth/password/forgot", json={"email": "mama@example.de"})
    tok = link_token(mailer.outbox[-1])
    assert c.post("/api/auth/password/reset", json={"token": tok, "password": "neues-pass-1"}).status_code == 200
    assert c.post("/api/auth/password/reset", json={"token": tok, "password": "nochmal-123"}).status_code == 400


def test_reset_rejects_short_password(env):
    c, mailer, *_ = env
    register(c)
    c.post("/api/auth/password/forgot", json={"email": "mama@example.de"})
    assert c.post("/api/auth/password/reset", json={"token": link_token(mailer.outbox[-1]), "password": "kurz"}).status_code == 422


def test_forgot_is_rate_limited(env):
    c, *_ = env
    codes = [c.post("/api/auth/password/forgot", json={"email": "x@example.de"}).status_code for _ in range(7)]
    assert codes[:5] == [200] * 5 and codes[-1] == 429


def test_mail_language_follows_request(env):
    c, mailer, *_ = env
    register(c)
    c.post("/api/auth/password/forgot", json={"email": "mama@example.de"}, headers={"X-Lang": "zh"})
    assert mailer.outbox[-1].subject == "重置密码"


# ------------------------------------------------------------------ Google
def start(c, consent=True):
    r = c.get("/api/auth/google/start", params={"consent": str(consent).lower()})
    assert r.status_code == 200, r.text
    state = parse_qs(urlparse(r.json()["url"]).query)["state"][0]
    return state, r.cookies.get("ls_oauth")


def callback(c, state, cookie, code="ok"):
    c.cookies.clear()
    if cookie:
        c.cookies.set("ls_oauth", cookie, path="/api/auth/google")
    r = c.get("/api/auth/google/callback", params={"code": code, "state": state})
    assert r.status_code == 303
    frag = parse_qs(urlparse(r.headers["location"]).fragment)
    return {k: v[0] for k, v in frag.items()}


def test_google_disabled_without_configuration(tmp_path):
    with TestClient(create_app(make_settings(tmp_path, commercial=True), mailer=Mailer(backend="outbox"))) as c:
        assert c.get("/api/auth/google/config").json() == {"enabled": False}
        assert c.get("/api/auth/google/start").status_code == 503


def test_google_start_returns_url_and_binds_to_browser(env):
    c, *_ = env
    assert c.get("/api/auth/google/config").json() == {"enabled": True}
    state, cookie = start(c)
    assert state and cookie


def test_google_creates_account_with_consent(env):
    c, mailer, *_ = env
    r = callback(c, *start(c, consent=True))
    assert r["token"] and r["pin"] == "0"
    h = {"Authorization": f"Bearer {r['token']}"}
    info = c.get("/api/family", headers=h).json()
    assert info["email"] == "eltern@example.de" and info["emailVerified"] is True
    assert mailer.outbox == []                       # Google hat die Adresse bereits bestätigt


def test_google_new_account_requires_consent(env):
    c, *_ = env
    r = callback(c, *start(c, consent=False))
    assert r == {"error": "auth.consent_required"}


def test_google_rejects_state_without_matching_cookie(env):
    c, *_ = env
    state, _ = start(c)
    assert callback(c, state, "falscher-wert") == {"error": "auth.google_failed"}
    assert callback(c, state, None) == {"error": "auth.google_failed"}


def test_google_rejects_forged_state(env):
    c, *_ = env
    _, cookie = start(c)
    assert callback(c, "abc.def", cookie) == {"error": "auth.google_failed"}


def test_google_rejects_unverified_email(env):
    c, _, g, _ = env
    g.profile_result = GoogleProfile("eltern@example.de", False)
    assert callback(c, *start(c)) == {"error": "auth.google_unverified"}


def test_google_error_from_provider(env):
    c, *_ = env
    assert callback(c, *start(c), code="bad") == {"error": "auth.google_failed"}


def test_google_logs_into_existing_verified_account_and_keeps_password(env):
    c, mailer, g, _ = env
    register(c, "eltern@example.de", "geheim-123")
    c.post("/api/auth/verify", json={"token": link_token(mailer.outbox[0])})
    r = callback(c, *start(c, consent=False))
    assert r["token"]
    assert c.post("/api/auth/login", json={"email": "eltern@example.de", "password": "geheim-123"}).status_code == 200


def test_google_login_invalidates_password_of_unverified_account(env):
    """Jemand legt ein Konto mit fremder Adresse an. Meldet sich der echte Besitzer mit Google an, verliert das Passwort seine Wirkung."""
    c, *_ = env
    squatter = register(c, "eltern@example.de", "angreifer-123")
    r = callback(c, *start(c, consent=False))
    assert r["token"]
    assert c.post("/api/auth/login", json={"email": "eltern@example.de", "password": "angreifer-123"}).status_code == 401
    assert c.get("/api/family", headers=squatter).status_code == 401
