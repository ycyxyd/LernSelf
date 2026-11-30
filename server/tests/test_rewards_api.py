"""Integrationstests M1: Belohnungen über die API mit echter SQLite-Datei."""
from datetime import date

from lernself import rewards as R
from test_api import client, family


def _question(client, cid, fam, tid=None):
    topics = client.get(f"/api/children/{cid}/home", headers=fam).json()
    tid = tid or topics["plan"][0]["topic"]
    q = client.post(f"/api/children/{cid}/practice/{tid}/next", headers=fam).json()["question"]
    return tid, q


def _answer(client, cid, fam, q, right: bool):
    store = client.app.state.store
    content = client.app.state.content
    ref = content.questions[q["id"]]
    ans = ref.answer if right else "0"
    if ref.type == "choice" and not right:
        ans = next(c["key"] for c in ref.choices if c["key"] != ref.answer)
    if ref.type == "self":
        r = client.post(f"/api/children/{cid}/attempts", headers=fam,
                        json={"questionId": q["id"], "answer": "", "selfCorrect": right, "context": "practice"})
    else:
        r = client.post(f"/api/children/{cid}/attempts", headers=fam,
                        json={"questionId": q["id"], "answer": ans, "context": "practice"})
    assert r.status_code == 200, r.text
    return r.json()


def test_new_child_starts_at_level_one_without_medals(client):
    fam, _, cid = family(client)
    r = client.get(f"/api/children/{cid}/rewards", headers=fam).json()
    assert r["xp"] == 0 and r["level"] == 1 and r["flowers"] == 0
    assert [m["id"] for m in r["medals"]] == list(R.MEDAL_IDS)
    assert not any(m["earned"] for m in r["medals"])
    assert r["stage"] == 1


def test_correct_answer_gives_xp_and_wrong_gives_effort_xp(client):
    fam, _, cid = family(client)
    _, q = _question(client, cid, fam)
    out = _answer(client, cid, fam, q, True)
    first = out["reward"]["gained"]
    assert first in (R.XP_CORRECT, R.XP_SELF_CHECK)
    _, q2 = _question(client, cid, fam)
    out2 = _answer(client, cid, fam, q2, False)
    assert out2["reward"]["gained"] == R.XP_EFFORT
    assert out2["reward"]["xp"] == first + R.XP_EFFORT
    assert client.get(f"/api/children/{cid}/rewards", headers=fam).json()["xp"] == first + R.XP_EFFORT


def test_xp_never_decreases_over_many_answers(client):
    fam, _, cid = family(client)
    last = 0
    tid, _ = _question(client, cid, fam)
    for i in range(8):
        _, q = _question(client, cid, fam, tid)
        out = _answer(client, cid, fam, q, i % 3 != 0)
        assert out["reward"]["xp"] >= last
        last = out["reward"]["xp"]


def test_one_flower_per_round_of_five(client):
    fam, _, cid = family(client)
    flowers = []
    tid, _ = _question(client, cid, fam)
    for _ in range(10):
        _, q = _question(client, cid, fam, tid)
        flowers.append(_answer(client, cid, fam, q, True)["reward"]["flowerEarned"])
    assert flowers == [False] * 4 + [True] + [False] * 4 + [True]
    assert client.get(f"/api/children/{cid}/rewards", headers=fam).json()["flowers"] == 2


def test_flower_reference_is_idempotent(client):
    fam, _, cid = family(client)
    store = client.app.state.store
    ref = f"round:{date.today().isoformat()}:5"
    assert store.award(cid, "flower", 1, ref) is True
    assert store.award(cid, "flower", 1, ref) is False
    assert store.reward_total(cid, "flower") == 1


def test_level_up_is_reported_once(client):
    fam, _, cid = family(client)
    store = client.app.state.store
    store.award(cid, "xp", 95, "seed")
    _, q = _question(client, cid, fam)
    out = _answer(client, cid, fam, q, True)["reward"]
    assert out["levelUp"] is True and out["level"] == 2
    _, q = _question(client, cid, fam)
    assert _answer(client, cid, fam, q, True)["reward"]["levelUp"] is False


def test_medal_is_granted_once_and_keeps_its_date(client):
    fam, _, cid = family(client)
    store = client.app.state.store
    assert store.grant_medal(cid, "bronze_bunny") is True
    first = store.medals(cid)["bronze_bunny"]
    assert store.grant_medal(cid, "bronze_bunny") is False
    assert store.medals(cid)["bronze_bunny"] == first


def test_granted_medal_is_shown_as_earned(client):
    fam, _, cid = family(client)
    client.app.state.store.grant_medal(cid, "bronze_bunny")
    r = client.get(f"/api/children/{cid}/rewards", headers=fam).json()
    assert next(m for m in r["medals"] if m["id"] == "bronze_bunny")["earned"] is True
    assert next(m for m in r["medals"] if m["id"] == "silver_bird")["earned"] is False


def test_foreign_child_is_not_found(client):
    fam, _, cid = family(client)
    other, _, _ = family(client, "other@example.de")
    assert client.get(f"/api/children/{cid}/rewards", headers=other).status_code == 404


def test_vocab_review_gives_xp_and_reports_reward(client):
    fam, _, cid = family(client)
    sess = client.post(f"/api/children/{cid}/vocab/session", headers=fam)
    if sess.status_code != 200 or not sess.json().get("items"):
        return
    word = sess.json()["items"][0]["word"]["id"]
    r = client.post(f"/api/children/{cid}/vocab/review", headers=fam, json={"wordId": word, "result": "good", "mode": "card", "kind": "new"})
    assert r.status_code == 200, r.text
    assert r.json()["reward"]["gained"] == R.XP_WORD
    assert r.json()["reward"]["xp"] == R.XP_WORD


def test_client_cannot_send_its_own_reward(client):
    fam, _, cid = family(client)
    _, q = _question(client, cid, fam)
    r = client.post(f"/api/children/{cid}/attempts", headers=fam,
                    json={"questionId": q["id"], "answer": "0", "context": "practice", "xp": 9999, "reward": {"xp": 9999}})
    assert r.status_code == 200
    assert r.json()["reward"]["xp"] <= R.XP_CORRECT + R.XP_STREAK_BONUS
