"""Komponententests M5: Token und Mailvorlagen."""
import smtplib

import pytest

from lernself import mailer as ML
from lernself import tokens as TK


def test_tokens_are_long_and_unique():
    a, b = TK.new_token(), TK.new_token()
    assert a != b and len(a) >= 40


def test_only_hash_is_stored_and_hash_is_stable():
    t = TK.new_token()
    assert TK.hash_token(t) == TK.hash_token(t)
    assert t not in TK.hash_token(t) and len(TK.hash_token(t)) == 64


def test_reset_is_shorter_lived_than_verify():
    assert TK.TTL["reset"] < TK.TTL["verify"]


@pytest.mark.parametrize("kind", ["verify", "reset", "password_changed"])
@pytest.mark.parametrize("lang", ["de", "en", "zh"])
def test_every_template_exists_in_every_language(kind, lang):
    subject, text, html = ML.render(kind, lang, link="https://x.test/t?token=abc")
    assert subject and text and html.startswith("<!doctype html>")
    if kind != "password_changed":
        assert "https://x.test/t?token=abc" in text


def test_unknown_language_falls_back_to_german():
    assert ML.render("verify", "fr", link="l")[0] == ML.render("verify", "de", link="l")[0]


def test_html_is_escaped_but_text_is_not():
    _, text, html = ML.render("verify", "en", link="https://x/?a=1&b=<2>")
    assert "a=1&b=<2>" in text
    assert "&lt;2&gt;" in html and "<2>" not in html


def test_outbox_backend_collects_mail():
    m = ML.Mailer(backend="outbox")
    assert m.send("verify", "a@b.de", "de", link="l") is True
    assert len(m.outbox) == 1 and m.outbox[0].to == "a@b.de"


def test_failed_smtp_returns_false_and_does_not_raise(monkeypatch):
    def boom(*a, **k):
        raise OSError("down")
    monkeypatch.setattr(smtplib, "SMTP", boom)
    m = ML.Mailer(backend="smtp", host="h")
    assert m.send("verify", "a@b.de", "de", link="l") is False


def test_smtp_builds_multipart_message(monkeypatch):
    sent = {}

    class Fake:
        def __init__(self, host, port, timeout=0): sent["hp"] = (host, port)
        def __enter__(self): return self
        def __exit__(self, *a): return False
        def starttls(self, context=None): sent["tls"] = True
        def login(self, u, p): sent["login"] = (u, p)
        def send_message(self, msg): sent["msg"] = msg

    monkeypatch.setattr(smtplib, "SMTP", Fake)
    m = ML.Mailer(backend="smtp", sender="LernSelf <no@lernself.test>", host="smtp.test", port=587, user="u", password="p")
    assert m.send("reset", "x@y.de", "en", link="L") is True
    msg = sent["msg"]
    assert msg["To"] == "x@y.de" and "no@lernself.test" in msg["From"]
    assert sent["tls"] and sent["login"] == ("u", "p")
    assert msg.is_multipart()


def test_file_backend_writes_one_text_file_per_mail(tmp_path):
    m = ML.Mailer(backend="file", file_dir=str(tmp_path))
    assert m.send("reset", "a@b.de", "en", link="https://x/t?token=abc") is True
    files = list(tmp_path.glob("*.txt"))
    assert len(files) == 1
    body = files[0].read_text()
    assert "To: a@b.de" in body and "https://x/t?token=abc" in body


def test_smtp_security_modes():
    assert ML.smtp_security("", 587) == "starttls"
    assert ML.smtp_security("", 465) == "ssl"
    assert ML.smtp_security("none", 1025) == "none"
    assert ML.smtp_security("SSL", 2525) == "ssl"
    assert ML.smtp_security("", 1025, starttls=False) == "none"
    assert ML.smtp_security("quatsch", 587) == "starttls"


def test_smtp_ssl_uses_implicit_tls(monkeypatch):
    sent = {}

    class FakeSSL:
        def __init__(self, host, port, timeout=0, context=None): sent["ssl"] = (host, port)
        def __enter__(self): return self
        def __exit__(self, *a): return False
        def starttls(self, context=None): sent["starttls"] = True
        def login(self, u, p): sent["login"] = (u, p)
        def send_message(self, msg): sent["msg"] = msg

    monkeypatch.setattr(smtplib, "SMTP_SSL", FakeSSL)
    m = ML.Mailer(backend="smtp", host="smtp.test", port=465, user="u", password="p")
    assert m.send("verify", "x@y.de", "de", link="L") is True
    assert sent["ssl"] == ("smtp.test", 465) and "starttls" not in sent and sent["msg"]["Date"]


def test_smtp_none_skips_tls_and_login_without_user(monkeypatch):
    sent = {}

    class Fake:
        def __init__(self, host, port, timeout=0): sent["hp"] = (host, port)
        def __enter__(self): return self
        def __exit__(self, *a): return False
        def starttls(self, context=None): sent["tls"] = True
        def login(self, u, p): sent["login"] = True
        def send_message(self, msg): sent["msg"] = msg

    monkeypatch.setattr(smtplib, "SMTP", Fake)
    m = ML.Mailer(backend="smtp", host="127.0.0.1", port=1025, security="none")
    assert m.send("reset", "a@b.de", "zh", link="L") is True
    assert "tls" not in sent and "login" not in sent and sent["hp"] == ("127.0.0.1", 1025)
