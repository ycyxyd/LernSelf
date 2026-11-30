import time

from test_api import client, family


def test_membership_coupon_grants_one_year_and_is_idempotent(client):
    fam, _, cid = family(client)
    client.app.state.store.create_promo_code("LS-TEST", max_redemptions=1)

    before = client.get("/api/family/membership", headers=fam).json()
    assert before["plan"] == "free" and before["active"] is False

    first = client.post("/api/family/membership/redeem", headers=fam, json={"code": "ls-test"})
    assert first.status_code == 200, first.text
    assert first.json()["plan"] == "premium"
    assert first.json()["activeUntil"] > time.time() + 364 * 86400

    repeat = client.post("/api/family/membership/redeem", headers=fam, json={"code": "LS-TEST"})
    assert repeat.status_code == 200
    assert repeat.json()["activeUntil"] == first.json()["activeUntil"]


def test_membership_coupon_cannot_be_redeemed_by_another_family(client):
    fam, _, _ = family(client)
    other, _, _ = family(client, "other@example.de")
    client.app.state.store.create_promo_code("LS-ONCE", max_redemptions=1)
    assert client.post("/api/family/membership/redeem", headers=fam, json={"code": "LS-ONCE"}).status_code == 200
    assert client.post("/api/family/membership/redeem", headers=other, json={"code": "LS-ONCE"}).status_code == 400


def test_membership_checkout_requires_configuration_and_parent_pin(client):
    fam, parent, _ = family(client)
    assert client.post("/api/family/membership/checkout", headers=fam).status_code == 403
    assert client.post("/api/family/membership/checkout", headers=parent).status_code == 503


def test_membership_webhook_rejects_missing_signature(client):
    response = client.post("/api/billing/webhook", content=b"{}")
    assert response.status_code == 503
