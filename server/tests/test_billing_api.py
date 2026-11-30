"""Integrationstests M6: Stripe-Webhook (echte Signatur), Portal, Checkout mit Rabattcode-Feld, RevenueCat."""
import hashlib
import hmac
import json
import time

import pytest
import stripe
from fastapi.testclient import TestClient

from lernself.api import create_app
from lernself.mailer import Mailer

from conftest import make_settings
from test_api import family

WH = "whsec_test_secret"
RC = "rc-secret-123"
DAY = 86400


@pytest.fixture()
def c(tmp_path):
    cfg = make_settings(tmp_path, commercial=True)
    cfg.stripe_secret_key = "sk_test_x"
    cfg.stripe_price_id = "price_1"
    cfg.stripe_webhook_secret = WH
    cfg.stripe_success_url = "https://lernself.test/ok"
    cfg.stripe_cancel_url = "https://lernself.test/cancel"
    cfg.revenuecat_webhook_auth = RC
    with TestClient(create_app(cfg, mailer=Mailer(backend="outbox"))) as client:
        yield client


def post_stripe(c, event, secret=WH, ts=None):
    body = json.dumps(event).encode()
    t = int(ts or time.time())
    sig = hmac.new(secret.encode(), f"{t}.".encode() + body, hashlib.sha256).hexdigest()
    return c.post("/api/billing/webhook", content=body, headers={"stripe-signature": f"t={t},v1={sig}", "content-type": "application/json"})


def ev(eid, typ, obj):
    return {"id": eid, "object": "event", "type": typ, "data": {"object": obj}}


def sub_obj(fid, status="active", end=None, where="item"):
    end = int(end or time.time() + 30 * DAY)
    o = {"id": "sub_1", "object": "subscription", "customer": "cus_1", "status": status, "metadata": {"family_id": fid}}
    if where == "item":
        o["items"] = {"data": [{"current_period_end": end}]}
    else:
        o["current_period_end"] = end
    return o


def membership(c, h):
    return c.get("/api/family/membership", headers=h).json()


def test_webhook_rejects_wrong_signature(c):
    assert post_stripe(c, ev("e1", "customer.subscription.updated", {}), secret="falsch").status_code == 400


def test_webhook_rejects_old_timestamp(c):
    assert post_stripe(c, ev("e1", "customer.subscription.updated", {}), ts=time.time() - 3600).status_code == 400


def test_payment_with_current_api_shape_grants_premium(c):
    """Regression: aktuelle Stripe-API liefert current_period_end an den Abo-Positionen, nicht am Abo."""
    fam, _, _ = family(c)
    fid = c.get("/api/family", headers=fam).json()  # nur Zugriff prüfen
    fid = c.app.state.store.family_by_email("parent@example.de")["id"]
    assert post_stripe(c, ev("e1", "checkout.session.completed", {"mode": "subscription", "customer": "cus_1", "subscription": "sub_1", "metadata": {"family_id": fid}})).status_code == 200
    assert membership(c, fam)["plan"] == "free"                 # erst die Abo-Meldung gibt Zugang
    assert post_stripe(c, ev("e2", "customer.subscription.created", sub_obj(fid))).status_code == 200
    m = membership(c, fam)
    assert m["plan"] == "premium" and m["activeUntil"] > time.time() + 29 * DAY and m["canManage"] is True


def test_old_api_shape_still_works(c):
    fam, _, _ = family(c)
    fid = c.app.state.store.family_by_email("parent@example.de")["id"]
    post_stripe(c, ev("e1", "customer.subscription.updated", sub_obj(fid, where="top")))
    assert membership(c, fam)["plan"] == "premium"


def test_replayed_event_is_ignored(c):
    fam, _, _ = family(c)
    fid = c.app.state.store.family_by_email("parent@example.de")["id"]
    post_stripe(c, ev("e1", "customer.subscription.updated", sub_obj(fid, end=time.time() + 10 * DAY)))
    first = membership(c, fam)["activeUntil"]
    # gleiche Ereignis-ID, andere Daten: darf nichts ändern
    post_stripe(c, ev("e1", "customer.subscription.updated", sub_obj(fid, end=time.time() + 300 * DAY)))
    assert membership(c, fam)["activeUntil"] == first


def test_payment_failed_keeps_access_during_grace_then_cancel_ends_it(c):
    fam, _, _ = family(c)
    fid = c.app.state.store.family_by_email("parent@example.de")["id"]
    post_stripe(c, ev("e1", "customer.subscription.updated", sub_obj(fid, end=time.time() + 2 * DAY)))
    post_stripe(c, ev("e2", "customer.subscription.updated", sub_obj(fid, status="past_due", end=time.time() - DAY)))
    m = membership(c, fam)
    assert m["stripeStatus"] == "past_due" and m["plan"] == "premium"      # Schonfrist
    post_stripe(c, ev("e3", "customer.subscription.updated", sub_obj(fid, status="past_due", end=time.time() - 8 * DAY)))
    assert membership(c, fam)["plan"] == "free"                              # Schonfrist abgelaufen
    post_stripe(c, ev("e4", "customer.subscription.deleted", sub_obj(fid, status="canceled")))
    assert membership(c, fam)["stripeStatus"] == "canceled"


def test_invoice_payment_failed_marks_past_due(c):
    fam, _, _ = family(c)
    fid = c.app.state.store.family_by_email("parent@example.de")["id"]
    post_stripe(c, ev("e1", "customer.subscription.updated", sub_obj(fid)))
    post_stripe(c, ev("e2", "invoice.payment_failed", {"customer": "cus_1", "subscription": "sub_1"}))
    assert membership(c, fam)["stripeStatus"] == "past_due"


def test_unknown_family_is_acknowledged_without_error(c):
    assert post_stripe(c, ev("e1", "customer.subscription.updated", sub_obj("gibtsnicht"))).status_code == 200


def test_checkout_offers_promotion_code_field(c, monkeypatch):
    fam, parent, _ = family(c)
    seen = {}

    class S:
        url = "https://checkout.stripe.test/s"

    monkeypatch.setattr(stripe.checkout.Session, "create", classmethod(lambda cls, **kw: seen.update(kw) or S()))
    r = c.post("/api/family/membership/checkout", headers=parent)
    assert r.status_code == 200 and r.json()["url"].startswith("https://")
    assert seen["allow_promotion_codes"] is True and seen["mode"] == "subscription"
    assert seen["subscription_data"]["metadata"]["family_id"]


def test_portal_needs_customer_and_parent_pin(c, monkeypatch):
    fam, parent, _ = family(c)
    assert c.post("/api/family/membership/portal", headers=fam).status_code == 403
    assert c.post("/api/family/membership/portal", headers=parent).status_code == 503     # noch kein Stripe-Kunde
    fid = c.app.state.store.family_by_email("parent@example.de")["id"]
    post_stripe(c, ev("e1", "customer.subscription.updated", sub_obj(fid)))

    class P:
        url = "https://billing.stripe.test/p"

    got = {}
    monkeypatch.setattr(stripe.billing_portal.Session, "create", classmethod(lambda cls, **kw: got.update(kw) or P()))
    r = c.post("/api/family/membership/portal", headers=parent)
    assert r.status_code == 200 and r.json()["url"] == "https://billing.stripe.test/p" and got["customer"] == "cus_1"


# ------------------------------------------------------------------ RevenueCat
def rc_post(c, event, auth=RC):
    return c.post("/api/billing/revenuecat", json={"event": event}, headers={"authorization": auth} if auth is not None else {})


def rc_event(fid, typ, exp=None, eid="r1", **kw):
    return {"id": eid, "type": typ, "app_user_id": fid, "expiration_at_ms": int((exp or time.time() + 30 * DAY) * 1000), **kw}


def test_revenuecat_requires_matching_authorization(c):
    assert rc_post(c, {"type": "TEST"}, auth="falsch").status_code == 401
    assert rc_post(c, {"type": "TEST"}, auth=None).status_code == 401


def test_revenuecat_is_closed_without_configuration(tmp_path):
    with TestClient(create_app(make_settings(tmp_path, commercial=True), mailer=Mailer(backend="outbox"))) as client:
        assert client.post("/api/billing/revenuecat", json={"event": {}}).status_code == 503


def test_revenuecat_purchase_grants_and_expiration_removes(c):
    fam, _, _ = family(c)
    fid = c.app.state.store.family_by_email("parent@example.de")["id"]
    assert rc_post(c, rc_event(fid, "INITIAL_PURCHASE")).status_code == 200
    m = membership(c, fam)
    assert m["plan"] == "premium" and m["storeStatus"] == "initial_purchase"
    rc_post(c, rc_event(fid, "CANCELLATION", eid="r2"))
    assert membership(c, fam)["plan"] == "premium"          # läuft bis Ablauf weiter
    rc_post(c, rc_event(fid, "EXPIRATION", eid="r3"))
    assert membership(c, fam)["plan"] == "free"


def test_revenuecat_replay_and_unknown_user_are_harmless(c):
    fam, _, _ = family(c)
    fid = c.app.state.store.family_by_email("parent@example.de")["id"]
    rc_post(c, rc_event(fid, "INITIAL_PURCHASE", exp=time.time() + 10 * DAY))
    first = membership(c, fam)["activeUntil"]
    rc_post(c, rc_event(fid, "INITIAL_PURCHASE", exp=time.time() + 300 * DAY))   # gleiche ID r1
    assert membership(c, fam)["activeUntil"] == first
    assert rc_post(c, rc_event("niemand", "INITIAL_PURCHASE", eid="r9")).status_code == 200


def test_web_and_store_access_combine_to_the_later_end(c):
    fam, _, _ = family(c)
    fid = c.app.state.store.family_by_email("parent@example.de")["id"]
    post_stripe(c, ev("e1", "customer.subscription.updated", sub_obj(fid, end=time.time() + 5 * DAY)))
    rc_post(c, rc_event(fid, "INITIAL_PURCHASE", exp=time.time() + 60 * DAY))
    assert membership(c, fam)["activeUntil"] > time.time() + 59 * DAY
