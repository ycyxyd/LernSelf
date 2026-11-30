"""Komponententests M6: Parameter für Stripe-Rabattcodes."""
import pytest

from lernself import stripe_promo as SP


def test_percent_once_coupon():
    assert SP.coupon_params(SP.PromoSpec(percent_off=20)) == {"duration": "once", "percent_off": 20}


def test_amount_coupon_needs_currency():
    p = SP.coupon_params(SP.PromoSpec(amount_off_cents=500, name="Herbst"))
    assert p == {"duration": "once", "name": "Herbst", "amount_off": 500, "currency": "eur"}


def test_repeating_coupon_has_months():
    assert SP.coupon_params(SP.PromoSpec(percent_off=50, duration="repeating", months=3))["duration_in_months"] == 3


@pytest.mark.parametrize("spec", [
    SP.PromoSpec(),                                                        # weder Prozent noch Betrag
    SP.PromoSpec(percent_off=10, amount_off_cents=100),                    # beides
    SP.PromoSpec(percent_off=0), SP.PromoSpec(percent_off=101),
    SP.PromoSpec(amount_off_cents=0),
    SP.PromoSpec(percent_off=10, duration="repeating"),                    # Monate fehlen
    SP.PromoSpec(percent_off=10, duration="once", months=2),               # Monate ohne repeating
    SP.PromoSpec(percent_off=10, duration="immer"),
    SP.PromoSpec(percent_off=10, max_redemptions=0),
    SP.PromoSpec(percent_off=10, expires_days=0),
])
def test_invalid_specs_are_rejected(spec):
    with pytest.raises(ValueError):
        SP.coupon_params(spec)


def test_promotion_code_uses_current_sdk_shape_and_restrictions():
    spec = SP.PromoSpec(percent_off=20, max_redemptions=100, expires_days=30, first_time_only=True)
    p = SP.promotion_code_params(spec, "cpn_1", "HERBST20", now=1000)
    assert p == {"promotion": {"type": "coupon", "coupon": "cpn_1"}, "code": "HERBST20", "max_redemptions": 100,
                 "expires_at": 1000 + 30 * 86400, "restrictions": {"first_time_transaction": True}}


def test_promotion_code_without_limits_is_minimal():
    assert SP.promotion_code_params(SP.PromoSpec(percent_off=5), "c", "X") == {"promotion": {"type": "coupon", "coupon": "c"}, "code": "X"}


def test_generated_codes_are_unique_and_unambiguous():
    codes = {SP.new_code() for _ in range(500)}
    assert len(codes) == 500
    assert all(c.startswith("LS-") and len(c) == 11 and not set(c[3:]) & set("01OI") for c in codes)


def test_create_calls_stripe_once_per_coupon_and_per_code(monkeypatch):
    import stripe
    calls = {"coupon": [], "promo": []}

    class C:
        id = "cpn_9"

    class P:
        def __init__(self, code): self.code = code

    monkeypatch.setattr(stripe.Coupon, "create", classmethod(lambda cls, **kw: calls["coupon"].append(kw) or C()))
    monkeypatch.setattr(stripe.PromotionCode, "create", classmethod(lambda cls, **kw: calls["promo"].append(kw) or P(kw["code"])))
    out = SP.create("sk_test", SP.PromoSpec(percent_off=10, max_redemptions=1), count=3)
    assert len(out) == 3 and len(calls["coupon"]) == 1 and len(calls["promo"]) == 3
    assert all(p["promotion"]["coupon"] == "cpn_9" for p in calls["promo"])
