"""Integrationstest: echte SMTP-Verbindung gegen einen lokalen Server (aiosmtpd), wie Mailpit in der Entwicklung."""
import socket
from email.header import decode_header, make_header

import pytest
from fastapi.testclient import TestClient

from lernself.api import create_app
from lernself.mailer import Mailer

aiosmtpd = pytest.importorskip("aiosmtpd")
from aiosmtpd.controller import Controller  # noqa: E402
from aiosmtpd.handlers import Message  # noqa: E402

from conftest import make_settings  # noqa: E402


class Inbox(Message):
    def __init__(self):
        super().__init__()
        self.mails = []

    def handle_message(self, message):
        self.mails.append(message)


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


@pytest.fixture
def smtp_server():
    inbox = Inbox()
    c = Controller(inbox, hostname="127.0.0.1", port=free_port())
    c.start()
    yield c, inbox
    c.stop()


def test_mailer_delivers_over_real_smtp(smtp_server):
    c, inbox = smtp_server
    m = Mailer(backend="smtp", sender="LernSelf <noreply@lernself.test>", host="127.0.0.1", port=c.port, security="none")
    assert m.send("reset", "eltern@example.de", "de", link="https://app.test/reset-password?token=abc") is True
    assert len(inbox.mails) == 1
    msg = inbox.mails[0]
    assert msg["To"] == "eltern@example.de" and str(make_header(decode_header(msg["Subject"]))) == "Passwort zurücksetzen"
    parts = {p.get_content_type(): p.get_payload(decode=True).decode() for p in msg.walk() if not p.is_multipart()}
    assert "token=abc" in parts["text/plain"] and "token=abc" in parts["text/html"]


def test_registration_sends_verify_mail_over_smtp(tmp_path, smtp_server):
    c, inbox = smtp_server
    cfg = make_settings(tmp_path, commercial=True)
    mailer = Mailer(backend="smtp", sender="LernSelf <noreply@lernself.test>", host="127.0.0.1", port=c.port, security="none")
    with TestClient(create_app(cfg, mailer=mailer)) as client:
        r = client.post("/api/auth/register", json={"email": "neu@example.de", "password": "geheim-123", "consent": True})
        assert r.status_code == 200
    assert any(m["To"] == "neu@example.de" and "verify-email?token=" in m.as_string() for m in inbox.mails)
