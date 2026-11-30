"""Regeln für den Mitgliedschaftsstatus aus Zahlungsereignissen. Rein, ohne Datenbank und ohne Netzwerk.

Stripe: Seit der API-Version 2025-03 steht das Periodenende an den Abo-Positionen (items.data[].current_period_end),
nicht mehr am Abo. Ältere Versionen liefern es am Abo. Beides wird gelesen.
"""
from __future__ import annotations

from typing import Any, Optional

GRACE_DAYS = 7              # bei Zahlungsproblemen (past_due) bleibt der Zugang noch so lange, Stripe versucht erneut abzubuchen
ACTIVE = {"active", "trialing"}
GRACE = {"past_due"}
ENDED = {"canceled", "unpaid", "incomplete", "incomplete_expired", "paused"}


def period_end(sub: dict[str, Any]) -> float:
    """Spätestes Periodenende eines Stripe-Abos in Sekunden (0, wenn unbekannt)."""
    ends: list[float] = []
    for it in ((sub.get("items") or {}).get("data") or []):
        v = it.get("current_period_end")
        if v:
            ends.append(float(v))
    top = sub.get("current_period_end")
    if top:
        ends.append(float(top))
    return max(ends) if ends else 0.0


def paid_until(status: str, end: float, now: float) -> float:
    """Bis wann der bezahlte Zugang gilt. Gibt 0 zurück, wenn kein Zugang besteht."""
    if status in ACTIVE:
        return end
    if status in GRACE:
        return end + GRACE_DAYS * 86400 if end else 0.0
    return 0.0


def stripe_event_update(event_type: str, obj: dict[str, Any], now: float) -> Optional[dict[str, Any]]:
    """Welche Mitgliedschaftsfelder ein Stripe-Ereignis setzt. None: Ereignis ändert nichts."""
    if event_type in {"customer.subscription.created", "customer.subscription.updated"}:
        status = str(obj.get("status") or "")
        return {"stripeStatus": status, "paidUntil": paid_until(status, period_end(obj), now),
                "stripeCustomerId": str(obj.get("customer") or ""), "stripeSubscriptionId": str(obj.get("id") or "")}
    if event_type == "customer.subscription.deleted":
        return {"stripeStatus": "canceled", "paidUntil": 0.0}
    if event_type == "checkout.session.completed":
        if obj.get("mode") not in (None, "subscription"):
            return None
        return {"stripeCustomerId": str(obj.get("customer") or ""), "stripeSubscriptionId": str(obj.get("subscription") or "")}
    if event_type == "invoice.payment_failed":
        return {"stripeStatus": "past_due"}
    return None


# RevenueCat (Käufe in App Store und Google Play)
RC_GRANT = {"INITIAL_PURCHASE", "RENEWAL", "UNCANCELLATION", "PRODUCT_CHANGE", "SUBSCRIPTION_EXTENDED", "REFUND_REVERSED", "NON_RENEWING_PURCHASE"}
RC_END = {"EXPIRATION"}   # CANCELLATION heißt nur "verlängert nicht mehr", der Zugang gilt bis zum Ablauf
RC_NOTE = {"CANCELLATION", "BILLING_ISSUE", "SUBSCRIPTION_PAUSED"}


def revenuecat_update(ev: dict[str, Any], now: float) -> Optional[dict[str, Any]]:
    """Mitgliedschaftsfelder aus einem RevenueCat-Ereignis (Feld event der Webhook-Nachricht)."""
    t = str(ev.get("type") or "")
    exp = ev.get("expiration_at_ms")
    until = float(exp) / 1000.0 if exp else 0.0
    if t in RC_GRANT:
        if until and until <= now:
            return None
        return {"storePaidUntil": until, "storeStatus": t.lower()}
    if t in RC_END:
        return {"storePaidUntil": 0.0, "storeStatus": "expired"}
    if t == "BILLING_ISSUE":
        grace = ev.get("grace_period_expiration_at_ms")
        return {"storeStatus": "billing_issue", **({"storePaidUntil": float(grace) / 1000.0} if grace else {})}
    if t in RC_NOTE:
        return {"storeStatus": t.lower()}
    return None
