"""Rabattcodes in Stripe anlegen (Coupon + Promotion Codes). Die Regeln prüft Stripe, wir bauen nur die Parameter.

Parameter laut Stripe-Dokumentation (docs.stripe.com/billing/subscriptions/coupons) und SDK 14 (API 2026-02-25.clover):
Coupon: percent_off oder amount_off+currency, duration (once, repeating, forever), duration_in_months, max_redemptions, redeem_by.
Promotion Code: promotion={"type": "coupon", "coupon": id}, code, max_redemptions, expires_at, restrictions.first_time_transaction.
"""
from __future__ import annotations

import secrets
import time
from dataclasses import dataclass
from typing import Any, Optional


@dataclass
class PromoSpec:
    percent_off: Optional[float] = None
    amount_off_cents: Optional[int] = None
    currency: str = "eur"
    duration: str = "once"                 # once, repeating, forever
    months: Optional[int] = None           # nur bei repeating
    max_redemptions: Optional[int] = None  # je Code
    expires_days: Optional[int] = None
    first_time_only: bool = False
    name: str = ""

    def validate(self) -> None:
        if (self.percent_off is None) == (self.amount_off_cents is None):
            raise ValueError("Entweder Prozent oder Betrag angeben")
        if self.percent_off is not None and not 0 < self.percent_off <= 100:
            raise ValueError("Prozent muss zwischen 0 und 100 liegen")
        if self.amount_off_cents is not None and self.amount_off_cents <= 0:
            raise ValueError("Betrag muss positiv sein")
        if self.duration not in {"once", "repeating", "forever"}:
            raise ValueError("duration: once, repeating oder forever")
        if self.duration == "repeating" and not (self.months and self.months > 0):
            raise ValueError("Bei repeating sind Monate nötig")
        if self.duration != "repeating" and self.months:
            raise ValueError("Monate nur bei repeating")
        if self.max_redemptions is not None and self.max_redemptions < 1:
            raise ValueError("max. Einlösungen >= 1")
        if self.expires_days is not None and self.expires_days < 1:
            raise ValueError("Gültigkeit >= 1 Tag")


def coupon_params(spec: PromoSpec) -> dict[str, Any]:
    spec.validate()
    p: dict[str, Any] = {"duration": spec.duration}
    if spec.name:
        p["name"] = spec.name
    if spec.percent_off is not None:
        p["percent_off"] = spec.percent_off
    else:
        p["amount_off"] = spec.amount_off_cents
        p["currency"] = spec.currency
    if spec.duration == "repeating":
        p["duration_in_months"] = spec.months
    return p


def promotion_code_params(spec: PromoSpec, coupon_id: str, code: str, now: Optional[float] = None) -> dict[str, Any]:
    p: dict[str, Any] = {"promotion": {"type": "coupon", "coupon": coupon_id}, "code": code}
    if spec.max_redemptions:
        p["max_redemptions"] = spec.max_redemptions
    if spec.expires_days:
        p["expires_at"] = int((now or time.time()) + spec.expires_days * 86400)
    if spec.first_time_only:
        p["restrictions"] = {"first_time_transaction": True}
    return p


def new_code(prefix: str = "LS") -> str:
    """Zufälliger Code aus Großbuchstaben und Ziffern ohne leicht verwechselbare Zeichen (0, O, 1, I)."""
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    return f"{prefix}-" + "".join(secrets.choice(alphabet) for _ in range(8))


def create(api_key: str, spec: PromoSpec, count: int = 1, codes: Optional[list[str]] = None) -> list[str]:
    """Legt einen Coupon und je Code einen Promotion Code an. Gibt die Codes zurück."""
    import stripe

    stripe.api_key = api_key
    coupon = stripe.Coupon.create(**coupon_params(spec))
    out: list[str] = []
    for code in (codes or [new_code() for _ in range(count)]):
        pc = stripe.PromotionCode.create(**promotion_code_params(spec, coupon.id, code))
        out.append(pc.code)
    return out
