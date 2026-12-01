"""E-Mail-Versand. Dienste (Resend, Postmark, Amazon SES) bieten SMTP an, daher reicht smtplib aus der Standardbibliothek.

Backends: "outbox" (Speicher, für Tests), "file" (je Mail eine Textdatei, für Browsertests und lokale Entwicklung),
"log" (nur ins Log), "smtp".
SMTP-Sicherheit: "starttls" (Port 587, Standard), "ssl" (Port 465, TLS von Anfang an), "none" (nur für Mailpit auf localhost).
Einrichtung und Anbieter: docs/MAIL.md.
Vorlagen: Jinja2 mit Autoescape, je Art und Sprache (de, en, zh).
"""
from __future__ import annotations

import logging
import smtplib
import ssl
import time
from dataclasses import dataclass, field
from email.message import EmailMessage
from email.utils import formataddr, formatdate, make_msgid
from typing import Any

from jinja2 import Environment

log = logging.getLogger("lernself.mail")

# Je Art und Sprache: Betreff, Text. Die HTML-Fassung entsteht aus demselben Text, damit beide gleich bleiben.
TEMPLATES: dict[str, dict[str, dict[str, str]]] = {
    "verify": {
        "de": {"subject": "Bitte bestätige deine E-Mail-Adresse",
               "body": "Hallo,\n\nbitte bestätige deine E-Mail-Adresse für LernSelf:\n{{ link }}\n\nDer Link gilt 48 Stunden. Wenn du dich nicht registriert hast, kannst du diese Nachricht ignorieren."},
        "en": {"subject": "Please confirm your email address",
               "body": "Hello,\n\nplease confirm your email address for LernSelf:\n{{ link }}\n\nThe link is valid for 48 hours. If you did not sign up, you can ignore this message."},
        "zh": {"subject": "请确认你的邮箱地址",
               "body": "你好，\n\n请确认你在 LernSelf 使用的邮箱地址：\n{{ link }}\n\n链接 48 小时内有效。如果不是你本人注册，请忽略这封邮件。"},
    },
    "reset": {
        "de": {"subject": "Passwort zurücksetzen",
               "body": "Hallo,\n\nüber diesen Link kannst du ein neues Passwort für LernSelf festlegen:\n{{ link }}\n\nDer Link gilt 1 Stunde und nur einmal. Wenn du das nicht angefordert hast, kannst du diese Nachricht ignorieren."},
        "en": {"subject": "Reset your password",
               "body": "Hello,\n\nuse this link to set a new password for LernSelf:\n{{ link }}\n\nThe link is valid for 1 hour and works once. If you did not request this, you can ignore this message."},
        "zh": {"subject": "重置密码",
               "body": "你好，\n\n通过下面的链接为 LernSelf 设置新密码：\n{{ link }}\n\n链接 1 小时内有效，只能使用一次。如果不是你本人操作，请忽略这封邮件。"},
    },
    "password_changed": {
        "de": {"subject": "Dein Passwort wurde geändert",
               "body": "Hallo,\n\ndas Passwort für dein LernSelf-Konto wurde geändert. Warst du das nicht, setze es bitte sofort über \"Passwort vergessen\" zurück."},
        "en": {"subject": "Your password was changed",
               "body": "Hello,\n\nthe password for your LernSelf account was changed. If this was not you, please reset it right away using \"Forgot password\"."},
        "zh": {"subject": "你的密码已更改",
               "body": "你好，\n\n你的 LernSelf 账号密码已更改。如果不是你本人操作，请立即通过“忘记密码”重置。"},
    },
}

_html_env = Environment(autoescape=True)
_text_env = Environment(autoescape=False)  # Klartext: kein HTML-Escaping


def render(kind: str, lang: str, **ctx: Any) -> tuple[str, str, str]:
    """Gibt (Betreff, Text, HTML) zurück. Unbekannte Sprache fällt auf Deutsch zurück."""
    t = TEMPLATES[kind].get(lang) or TEMPLATES[kind]["de"]
    text = _text_env.from_string(t["body"]).render(**ctx)
    html_text = _html_env.from_string(t["body"]).render(**ctx)
    html_body = str(html_text).replace("\n", "<br>")
    html = f'<!doctype html><html><body style="font-family:system-ui,sans-serif;line-height:1.5"><p>{html_body}</p></body></html>'
    return t["subject"], text, html


@dataclass
class Mail:
    to: str
    subject: str
    text: str
    html: str


@dataclass
class Mailer:
    backend: str = "log"
    sender: str = "LernSelf <noreply@localhost>"
    host: str = ""
    port: int = 587
    user: str = ""
    password: str = ""
    starttls: bool = True
    security: str = ""          # "starttls", "ssl" oder "none"; leer = aus starttls bzw. Port ableiten
    file_dir: str = ""
    outbox: list[Mail] = field(default_factory=list)

    def send(self, kind: str, to: str, lang: str, **ctx: Any) -> bool:
        subject, text, html = render(kind, lang, **ctx)
        mail = Mail(to, subject, text, html)
        try:
            if self.backend == "outbox":
                self.outbox.append(mail)
            elif self.backend == "file":
                from pathlib import Path
                d = Path(self.file_dir or "mail-outbox")
                d.mkdir(parents=True, exist_ok=True)
                (d / f"{time.time_ns()}.txt").write_text(f"To: {to}\nSubject: {mail.subject}\n\n{mail.text}\n", encoding="utf-8")
            elif self.backend == "smtp":
                self._smtp(mail)
            else:
                log.info("MAIL an %s: %s", to, subject)
            return True
        except Exception:
            log.exception("Mailversand an %s fehlgeschlagen (%s)", to, kind)
            return False

    def _smtp(self, mail: Mail) -> None:
        msg = EmailMessage()
        name, _, addr = self.sender.partition("<")
        msg["From"] = formataddr((name.strip(), addr.rstrip(">").strip())) if addr else self.sender
        msg["To"] = mail.to
        msg["Subject"] = mail.subject
        msg["Message-ID"] = make_msgid()
        msg.set_content(mail.text)
        msg.add_alternative(mail.html, subtype="html")
        msg["Date"] = formatdate(localtime=False)
        mode = smtp_security(self.security, self.port, self.starttls)
        ctx = ssl.create_default_context()
        conn = smtplib.SMTP_SSL(self.host, self.port, timeout=15, context=ctx) if mode == "ssl" else smtplib.SMTP(self.host, self.port, timeout=15)
        with conn as s:
            if mode == "starttls":
                s.starttls(context=ctx)
            if self.user:
                s.login(self.user, self.password)
            s.send_message(msg)


def smtp_security(security: str, port: int, starttls: bool = True) -> str:
    """Verbindungsart. Ausdrücklich gesetzt gilt; sonst Port 465 = ssl, sonst starttls (oder none, wenn abgeschaltet)."""
    s = (security or "").strip().lower()
    if s in ("starttls", "ssl", "none"):
        return s
    if port == 465:
        return "ssl"
    return "starttls" if starttls else "none"
