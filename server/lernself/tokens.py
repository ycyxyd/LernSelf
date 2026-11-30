"""Einmal-Token für E-Mail-Bestätigung und Passwort zurücksetzen.

Der Link enthält einen zufälligen Wert (secrets.token_urlsafe). In der Datenbank liegt nur dessen SHA-256-Hash,
mit Ablaufzeit und Benutzt-Markierung. So hilft ein Datenbankauszug nicht beim Einlösen.
"""
from __future__ import annotations

import hashlib
import secrets
import time
from typing import Optional

TTL = {"verify": 48 * 3600, "reset": 3600}


def new_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()


def issue(store, fid: str, kind: str) -> str:
    raw = new_token()
    store.add_auth_token(hash_token(raw), fid, kind, time.time() + TTL[kind])
    return raw


def redeem(store, raw: str, kind: str) -> Optional[str]:
    if not raw or len(raw) > 200:
        return None
    return store.consume_auth_token(hash_token(raw), kind)
