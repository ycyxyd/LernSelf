"""Komponententests M6: Statusregeln für Stripe und RevenueCat."""
import pytest

from lernself import billing_rules as B

NOW = 1_800_000_000.0
DAY = 86400


def sub(status="active", end=NOW + 30 * DAY, where="item"):
    s = {"id": "sub_1", "customer": "cus_1", "status": status}
    if where == "item":
        s["items"] = {"data": [{"current_period_end": int(end)}]}
    else:
        s["current_period_end"] = int(end)
    return s


def test_period_end_reads_item_level_field_of_current_api():
    assert B.period_end(sub(where="item")) == NOW + 30 * DAY


def test_period_end_reads_top_level_field_of_old_api():
    assert B.period_end(sub(where="top")) == NOW + 30 * DAY


def test_period_end_takes_latest_of_several_items():
    s = {"items": {"data": [{"current_period_end": 100}, {"current_period_end": 300}, {"current_period_end": 200}]}}
    assert B.period_end(s) == 300


def test_period_end_unknown_is_zero():
    assert B.period_end({}) == 0.0 and B.period_end({"items": {"data": []}}) == 0.0


@pytest.mark.parametrize("status", ["active", "trialing"])
def test_active_statuses_give_access_until_period_end(status):
    assert B.paid_until(status, NOW + DAY, NOW) == NOW + DAY


def test_past_due_keeps_access_for_grace_period():
    assert B.paid_until("past_due", NOW + DAY, NOW) == NOW + DAY + B.GRACE_DAYS * DAY


@pytest.mark.parametrize("status", ["canceled", "unpaid", "incomplete", "incomplete_expired", "paused", "gibtsnicht"])
def test_ended_or_unknown_statuses_give_no_access(status):
    assert B.paid_until(status, NOW + DAY, NOW) == 0.0


def test_subscription_updated_sets_status_and_access():
    u = B.stripe_event_update("customer.subscription.updated", sub("active"), NOW)
    assert u == {"stripeStatus": "active", "paidUntil": NOW + 30 * DAY, "stripeCustomerId": "cus_1", "stripeSubscriptionId": "sub_1"}


def test_subscription_deleted_removes_access():
    assert B.stripe_event_update("customer.subscription.deleted", sub(), NOW) == {"stripeStatus": "canceled", "paidUntil": 0.0}


def test_payment_failed_marks_past_due_without_touching_access():
    assert B.stripe_event_update("invoice.payment_failed", {}, NOW) == {"stripeStatus": "past_due"}


def test_checkout_completed_only_links_ids():
    u = B.stripe_event_update("checkout.session.completed", {"mode": "subscription", "customer": "c", "subscription": "s"}, NOW)
    assert u == {"stripeCustomerId": "c", "stripeSubscriptionId": "s"}
    assert B.stripe_event_update("checkout.session.completed", {"mode": "payment"}, NOW) is None


def test_unknown_event_changes_nothing():
    assert B.stripe_event_update("charge.refunded", {}, NOW) is None


# RevenueCat
def rc(t, exp=NOW + 30 * DAY, **kw):
    return {"type": t, "expiration_at_ms": int(exp * 1000) if exp else None, **kw}


@pytest.mark.parametrize("t", ["INITIAL_PURCHASE", "RENEWAL", "UNCANCELLATION", "PRODUCT_CHANGE"])
def test_revenuecat_grant_sets_access(t):
    assert B.revenuecat_update(rc(t), NOW)["storePaidUntil"] == NOW + 30 * DAY


def test_revenuecat_grant_with_past_expiry_is_ignored():
    assert B.revenuecat_update(rc("RENEWAL", exp=NOW - DAY), NOW) is None


def test_revenuecat_cancellation_keeps_access_until_expiry():
    u = B.revenuecat_update(rc("CANCELLATION"), NOW)
    assert u == {"storeStatus": "cancellation"} and "storePaidUntil" not in u


def test_revenuecat_expiration_removes_access():
    assert B.revenuecat_update(rc("EXPIRATION"), NOW)["storePaidUntil"] == 0.0


def test_revenuecat_billing_issue_uses_grace_period_end():
    u = B.revenuecat_update(rc("BILLING_ISSUE", grace_period_expiration_at_ms=int((NOW + 3 * DAY) * 1000)), NOW)
    assert u["storePaidUntil"] == NOW + 3 * DAY and u["storeStatus"] == "billing_issue"


def test_revenuecat_unknown_and_test_events_change_nothing():
    assert B.revenuecat_update({"type": "TEST"}, NOW) is None
