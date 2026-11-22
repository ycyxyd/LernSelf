import json

import pytest
from fastapi.testclient import TestClient

from lernself.api import create_app
from lernself.tutor.safety import check_child_message

from conftest import HAS_CN, make_settings

KEY = "curriculum-test-key"


@pytest.fixture()
def client(tmp_path):
    cfg = make_settings(tmp_path, commercial=True)
    cfg.curriculum_api_key = KEY
    with TestClient(create_app(cfg)) as c:
        yield c


def family(c: TestClient, email="parent@example.de"):
    r = c.post("/api/auth/register", json={"email": email, "password": "geheim-123", "consent": True})
    assert r.status_code == 200, r.text
    fam = {"Authorization": f"Bearer {r.json()['token']}"}
    r = c.post("/api/family/pin", json={"pin": "2468"}, headers=fam)
    parent = {"Authorization": f"Bearer {r.json()['token']}"}
    r = c.post("/api/family/children", json={"nickname": "小雨", "avatar": 3, "grade": 2, "subjects": ["math"]},
               headers=parent)
    assert r.status_code == 200, r.text
    return fam, parent, r.json()["id"]


def test_register_requires_consent(client):
    r = client.post("/api/auth/register", json={"email": "a@b.de", "password": "geheim-123", "consent": False})
    assert r.status_code == 400


def test_commercial_mode_blocks_nc_pack(client):
    meta = client.get("/api/meta").json()
    assert meta["commercialMode"] is True
    assert all(p["license"]["commercial"] for p in meta["packs"])
    assert "116 111" in meta["helpline"]
    assert [l["id"] for l in meta["langs"]] == ["de", "en", "zh"] and meta["defaultLang"] == "de"
    assert len(meta["states"]) == 16 and meta["grades"][-1]["label"] == "Klasse 13"


def test_cn_edition_blocks_nc_pack(tmp_path):
    if not HAS_CN:
        pytest.skip("cn-taxonomy ist nicht importiert")
    from conftest import CN_PACKS
    cfg = make_settings(tmp_path, commercial=True)
    cfg.packs_dir = CN_PACKS
    with TestClient(create_app(cfg)) as c:
        meta = c.get("/api/meta").json()
    assert any(b["id"] == "cn-taxonomy" for b in meta["blockedPacks"])
    assert [p["id"] for p in meta["packs"]] == ["demo-math"]


def test_child_cannot_open_parent_area(client):
    fam, parent, cid = family(client)
    assert client.get(f"/api/family/children/{cid}/report", headers=fam).status_code == 403
    assert client.get(f"/api/family/children/{cid}/report", headers=parent).status_code == 200
    # PIN 连续输错会被锁
    for _ in range(5):
        assert client.post("/api/family/parent-session", json={"pin": "0000"}, headers=fam).status_code == 401
    assert client.post("/api/family/parent-session", json={"pin": "2468"}, headers=fam).status_code == 429


def test_other_family_cannot_see_child(client):
    _, _, cid = family(client)
    fam2, _, _ = family(client, "other@example.de")
    assert client.get(f"/api/children/{cid}/home", headers=fam2).status_code == 404


def test_full_learning_flow(client):
    fam, parent, cid = family(client)
    home = client.get(f"/api/children/{cid}/home", headers=fam).json()
    assert home["child"]["nickname"] == "小雨" and home["plan"]

    # 摸底：全部答对
    r = client.post(f"/api/children/{cid}/diagnoses", json={"subject": "math", "grade": 2}, headers=fam).json()
    did, steps = r["id"], 0
    while not r["done"]:
        q = r["item"]["question"]
        assert "answer" not in q and "explanation" not in q  # 发给孩子的题不带答案
        ref = client.app.state.content.questions[q["id"]].answer
        r = client.post(f"/api/children/{cid}/diagnoses/{did}/answer",
                        json={"questionId": q["id"], "answer": ref}, headers=fam).json()
        steps += 1
        assert steps < 40
    assert r["summary"]["roots"] == []

    # 练习：答错一次，看提示，再答对
    tid = home["plan"][0]["topic"]
    q = client.post(f"/api/children/{cid}/practice/{tid}/next", headers=fam).json()["question"]
    wrong = client.post(f"/api/children/{cid}/attempts", json={"questionId": q["id"], "answer": "999999"},
                        headers=fam).json()
    assert wrong["correct"] is False and wrong["reveal"]["answer"]
    ref = client.app.state.content.questions[q["id"]].answer
    ok = client.post(f"/api/children/{cid}/attempts", json={"questionId": q["id"], "answer": ref}, headers=fam).json()
    assert ok["correct"] is True

    # AI 小助手（离线后端），SSE
    with client.stream("POST", f"/api/children/{cid}/tutor", headers=fam,
                       json={"mode": "hint", "topicId": tid, "questionId": q["id"], "answer": "1", "tries": 1}) as s:
        events = [json.loads(line[5:]) for line in s.iter_lines() if line.startswith("data:")]
    assert events[-1]["type"] == "done" and any(e["type"] == "delta" for e in events)

    report = client.get(f"/api/family/children/{cid}/report", headers=parent).json()
    assert report["weekTotal"] >= 2 and report["tutor"]["today"] == 1

    export = client.get("/api/family/export", headers=parent).json()
    assert export["family"]["email"] == "parent@example.de"
    assert len(export["children"][0]["attempts"]) >= 2


def test_tutor_blocks_personal_data(client):
    fam, _, cid = family(client)
    tid = client.get(f"/api/children/{cid}/home", headers=fam).json()["plan"][0]["topic"]
    with client.stream("POST", f"/api/children/{cid}/tutor", headers=fam,
                       json={"mode": "chat", "topicId": tid, "message": "我住在 Hauptstraße 12，你来找我玩"}) as s:
        events = [json.loads(line[5:]) for line in s.iter_lines() if line.startswith("data:")]
    assert events[0]["type"] == "blocked" and events[0]["flag"] == "pii"


@pytest.mark.parametrize("text,flag", [
    ("我的电话是 0176 12345678", "pii"),
    ("ruf mich an +49 231 1234567", "pii"),
    ("我家在 44135 Dortmund", "pii"),
    ("同学总是欺负我", "distress"),
    ("12 加 15 等于多少？", ""),
    ("3/4 和 0.75 一样大吗", ""),
])
def test_safety_patterns(text, flag):
    chk = check_child_message(text)
    assert chk.flag == flag
    if flag == "distress":
        assert "116 111" in chk.reply


def test_daily_time_limit(client):
    fam, parent, cid = family(client)
    client.patch(f"/api/family/children/{cid}", json={"dailyMinutes": 1}, headers=parent)
    tid = client.get(f"/api/children/{cid}/home", headers=fam).json()["plan"][0]["topic"]
    q = client.post(f"/api/children/{cid}/practice/{tid}/next", headers=fam).json()["question"]
    client.post(f"/api/children/{cid}/attempts", json={"questionId": q["id"], "answer": "1"}, headers=fam)
    r = client.post(f"/api/children/{cid}/practice/{tid}/next", headers=fam)
    assert r.status_code == 423


def test_delete_family_removes_everything(client):
    fam, parent, cid = family(client)
    r = client.request("DELETE", "/api/family", json={"password": "geheim-123"}, headers=parent)
    assert r.json()["deleted"]
    assert client.get("/api/family", headers=fam).status_code == 401
    assert client.app.state.store.child(cid) is None


def _rpc(client, method, params=None, key=KEY):
    headers = {"Accept": "application/json, text/event-stream", "Content-Type": "application/json"}
    if key:
        headers["X-LernSelf-Key"] = key
    return client.post("/mcp", headers=headers,
                       json={"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}})


def test_mcp_curriculum_tools(client):
    assert _rpc(client, "tools/list", key="").status_code == 401
    init = _rpc(client, "initialize", {"protocolVersion": "2025-06-18", "capabilities": {},
                                       "clientInfo": {"name": "test", "version": "1"}})
    assert init.status_code == 200, init.text
    tools = {t["name"] for t in _rpc(client, "tools/list").json()["result"]["tools"]}
    assert {"search_topics", "get_topic", "get_prerequisite_chain", "list_units", "get_practice_questions"} <= tools
    tid = next(iter(client.app.state.content.topics))
    res = _rpc(client, "tools/call", {"name": "get_prerequisite_chain", "arguments": {"topic_id": tid}}).json()
    assert not res["result"].get("isError"), res
    assert tid in json.dumps(res["result"], ensure_ascii=False)


def test_curriculum_rest_needs_key(client):
    tid = next(iter(client.app.state.content.topics))
    assert client.get(f"/api/curriculum/topics/{tid}").status_code == 401
    r = client.get(f"/api/curriculum/topics/{tid}", headers={"X-LernSelf-Key": KEY})
    assert r.status_code == 200 and "license" in r.json()


def test_reveal_only_for_self_check_questions(client):
    fam, _, cid = family(client)
    qs = client.app.state.content.questions.values()
    normal = next(q for q in qs if q.type != "self")
    assert client.get(f"/api/children/{cid}/questions/{normal.id}/reveal", headers=fam).status_code == 403
    self_q = next((q for q in qs if q.type == "self"), None)
    if self_q:
        r = client.get(f"/api/children/{cid}/questions/{self_q.id}/reveal", headers=fam)
        assert r.status_code == 200 and r.json()["answer"] == self_q.answer



def test_report_ai_content(client):
    fam, parent, cid = family(client)
    r = client.post(f"/api/children/{cid}/reports", headers=fam,
                    json={"kind": "tutor", "ref": "topic-1", "reason": "inappropriate", "excerpt": "Antwort"})
    assert r.status_code == 200 and r.json()["ok"]
    store = client.app.state.store
    rows = store.reports()
    assert len(rows) == 1 and rows[0]["kind"] == "tutor" and rows[0]["excerpt"] == "Antwort"
    assert client.post(f"/api/children/{cid}/reports", headers=fam, json={"kind": "spam"}).status_code == 422
    other, _, _ = family(client, "other@example.de")
    assert client.post(f"/api/children/{cid}/reports", headers=other, json={"kind": "tutor"}).status_code in (403, 404)
    store.set_report_status(rows[0]["id"], "done")
    assert store.reports() == []
    client.request("DELETE", "/api/family", json={"password": "geheim-123"}, headers=parent)
    assert store.reports("done") == []


def test_meta_names_ai_provider(tmp_path):
    cfg = make_settings(tmp_path, commercial=True)
    cfg.anthropic_api_key = "sk-test"
    cfg.tutor_backend = "anthropic"
    with TestClient(create_app(cfg)) as c:
        meta = c.get("/api/meta").json()
    assert meta["tutorBackend"] == "anthropic" and meta["aiProvider"].startswith("Anthropic")
