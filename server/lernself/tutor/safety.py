"""Einfache Prüfung von Kinder-Eingaben und KI-Ausgaben.

Das ist eine erste, einfache Schutzschicht. Sie ersetzt weder die Sicherheitsfunktionen des Modellanbieters
noch die Aufsicht der Eltern. Abgefangene Nachrichten werden im Elternbereich markiert.

Erkannt werden persönliche Angaben in deutschen, englischen und chinesischen Schreibweisen, damit sie
nicht beim Sprachmodell landen.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Optional

from ..i18n import helpline, tr

_PII = [
    # Deutsche Handy- und Festnetznummern: +49 / 0049 / 0
    (re.compile(r"(?<!\d)(?:\+49|0049|0)\s?1[5-7]\d[\s/-]?\d{3,4}[\s-]?\d{3,5}(?!\d)"), "pii.phone"),
    (re.compile(r"(?<!\d)(?:\+49|0049)\s?\d{2,5}[\s/-]?\d{3,}[\s-]?\d{0,5}(?!\d)"), "pii.phone"),
    (re.compile(r"(?<!\d)0\d{2,5}[\s/-]\d{4,8}(?!\d)"), "pii.phone"),
    # Chinesische Handynummer und Ausweisnummer
    (re.compile(r"(?<!\d)1[3-9]\d{9}(?!\d)"), "pii.mobile"),
    (re.compile(r"(?<!\d)\d{17}[\dXx](?!\d)"), "pii.id"),
    (re.compile(r"\bDE\d{2}(?:\s?\d{4}){4}\s?\d{2}\b", re.I), "pii.bank"),
    (re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+"), "pii.email"),
    (re.compile(r"(?:微信|QQ|qq|WhatsApp|whatsapp|Instagram|instagram|insta|TikTok|tiktok|Snapchat|snapchat|Discord|discord|抖音)"
                r"\s*(?:号|name|Name|account|Konto)?\s*[:：是=]?\s*@?[\w.-]{4,}"), "pii.social"),
    # Deutsche Adressen: Musterstraße 12 / Hauptstr. 3a / 12345 Dortmund
    (re.compile(r"[A-Za-zÄÖÜäöüß-]{3,}(?:straße|strasse|str\.|weg|allee|platz|gasse|ring|damm|ufer)\s*\d+\s?[a-z]?\b",
                re.I), "pii.address"),
    (re.compile(r"(?<!\d)\d{5}\s+[A-ZÄÖÜ][a-zäöüß]{2,}"), "pii.address"),
    (re.compile(r"\b(?:ich wohne in der|wir wohnen in der|meine adresse ist|my address is|i live at|i live on)\b", re.I),
     "pii.address"),
    (re.compile(r"\b\d+\s+[A-Z][a-z]+\s+(?:Street|St\.|Road|Rd\.|Avenue|Ave\.|Lane)\b"), "pii.address"),
    # Chinesische Adresse
    (re.compile(r"(?:我家|家住|住在|地址)[^，。！？\s]{0,6}(?:路|街|号|小区|村|楼|栋|单元|室|Straße|str)"), "pii.address"),
    (re.compile(r"(?:密码|Passwort|password|Kennwort)\s*(?:ist|is)?\s*[:：是=]?\s*\S{4,}", re.I), "pii.password"),
]

_DISTRESS = re.compile(
    r"不想活|想死|自杀|伤害自己|割自己|有人打我|被打|欺负我|被欺负|不敢回家|害怕回家|有人摸我|离家出走|好想哭|活着没意思"
    r"|没人喜欢我|我好害怕"
    r"|ich will nicht mehr leben|ich will sterben|ich bring mich um|mich umbringen|selbstmord|suizid"
    r"|ritzen|ich ritze|mir weh ?tun|gemobbt|mobben mich|schlägt mich|schlagen mich|angst nach hause|niemand mag mich"
    r"|fasst mich an|von zu hause weglaufen"
    r"|i want to die|kill myself|suicide|hurt myself|cut myself|someone hits me|being bullied|bully me"
    r"|scared to go home|nobody likes me|touches me",
    re.I,
)


@dataclass
class Check:
    ok: bool
    reply: Optional[str] = None
    flag: str = ""


def check_child_message(text: str) -> Check:
    text = text or ""
    if len(text) > 400:
        return Check(False, tr("safety.too_long"), "too_long")
    if _DISTRESS.search(text):
        return Check(False, tr("safety.distress", helpline=helpline()), "distress")
    for pat, what in _PII:
        if pat.search(text):
            return Check(False, tr("safety.pii", what=tr(what)), "pii")
    return Check(True)


_URL = re.compile(r"https?://\S+|www\.\S+")


def clean_output(text: str) -> str:
    return _URL.sub(tr("safety.link_hidden"), text)
