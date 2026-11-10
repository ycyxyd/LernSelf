"""KI-Lernpfade mit einem gefälschten Sprachmodell, dazu Sprache der API-Antworten."""
import json
import time

import pytest
from fastapi.testclient import TestClient

from lernself.api import create_app
from lernself.generate import GenerationError, PathSpec, clean_questions, generate_path, parse_json

from conftest import make_settings

OUTLINE = {
    "title": "Brüche addieren",
    "description": "Vom Bruchteil bis zum Addieren ungleichnamiger Brüche.",
    "units": [
        {"name": "Grundlagen", "topics": [
            {"key": "k1", "name": "Teiler und Vielfache", "grade": 5, "summary": "Teiler gehen ohne Rest auf.",
             "goals": ["Ich kann Teiler finden."], "prerequisites": []},
            {"key": "k2", "name": "Brüche verstehen", "grade": 5, "summary": "Ein Bruch ist ein Teil eines Ganzen.",
             "goals": ["Ich kann Brüche lesen."], "prerequisites": []}]},
        {"name": "Addieren", "topics": [
            {"key": "k3", "name": "Brüche erweitern", "grade": 6, "summary": "Zähler und Nenner mal dieselbe Zahl.",
             "goals": ["Ich kann erweitern."], "prerequisites": ["k1", "k2", "k4"]},
            {"key": "k4", "name": "Unbrauchbar", "grade": 6, "summary": "Hier liefert das Modell kaputte Aufgaben.",
             "goals": [], "prerequisites": ["k2"]},
            {"key": "k5", "name": "Ungleichnamige Brüche addieren", "grade": 6,
             "summary": "Erst gleichnamig machen, dann addieren. Mehr unter https://example.com",
             "goals": ["Ich kann addieren."], "prerequisites": ["k3", "k5"]}]},
    ],
}


def good_questions(tag):
    return {"questions": [
        {"level": 1, "type": "numeric", "prompt": f"{tag}: 1/2 + 1/4 = ?", "answer": "3/4", "explanation": "2/4 + 1/4"},
        {"level": 1, "type": "numeric", "prompt": f"{tag}: 0,5 + 0,25 = ?", "answer": "0.75", "explanation": "..."},
        {"level": 2, "type": "choice", "prompt": f"{tag}: Welcher Bruch ist größer?",
         "choices": [{"key": "A", "text": "1/3"}, {"key": "B", "text": "1/5"}], "answer": "A", "explanation": "..."},
        {"level": 2, "type": "short", "prompt": f"{tag}: Wie heißt die Zahl unter dem Bruchstrich?",
         "answer": "Nenner", "accept": ["der Nenner"], "explanation": "..."},
        # kaputt: Lösung passt nicht zum Typ, Schlüssel fehlt, doppelte Antwortoptionen
        {"level": 2, "type": "numeric", "prompt": f"{tag}: kaputt", "answer": "drei Viertel", "explanation": ""},
        {"level": 3, "type": "choice", "prompt": f"{tag}: kaputt 2", "choices": [{"key": "A", "text": "1"}],
         "answer": "C", "explanation": ""},
    ]}


class FakeCompleter:
    name = "fake"

    def __init__(self, outline=None):
        self.outline = outline or OUTLINE
        self.calls = []

    async def complete(self, system, user, lang):
        self.calls.append((system[:20], lang))
        if "learning paths" in system:
            return "```json\n" + json.dumps(self.outline, ensure_ascii=False) + "\n```"
        if "Unbrauchbar" in user:
            return json.dumps({"questions": [{"type": "numeric", "prompt": "x?", "answer": "abc"}]})
        name = user.split("Knowledge point: ")[1].split("\n")[0]
        return "Hier sind die Aufgaben: " + json.dumps(good_questions(name), ensure_ascii=False)


def setup(c):
    r = c.post("/api/auth/register", json={"email": "p@example.de", "password": "geheim-123", "consent": True})
    fam = {"Authorization": f"Bearer {r.json()['token']}"}
    parent = {"Authorization": f"Bearer {c.post('/api/family/pin', json={'pin': '2468'}, headers=fam).json()['token']}"}
    a = c.post("/api/family/children", json={"nickname": "Mia", "grade": 6, "lang": "de", "state": "NW",
                                             "school": "gymnasium"}, headers=parent).json()
    b = c.post("/api/family/children", json={"nickname": "Ben", "grade": 4}, headers=parent).json()
    return fam, parent, a["id"], b["id"]


def wait_ready(c, cid, pid, fam, timeout=10):
    t0 = time.time()
    while time.time() - t0 < timeout:
        p = c.get(f"/api/children/{cid}/paths/{pid}", headers=fam).json()
        if p["status"] in ("ready", "failed"):
            return p
        time.sleep(0.05)
    raise AssertionError("Lernpfad wurde nicht fertig")


@pytest.fixture()
def app_parts(tmp_path):
    fake = FakeCompleter()
    cfg = make_settings(tmp_path, commercial=True)
    return cfg, fake


def test_generate_path_cleans_and_bridges():
    import asyncio
    spec = PathSpec(subject="math", grade=6, goal="Brüche addieren", state="NW", school="gymnasium")
    data = asyncio.run(generate_path(FakeCompleter(), spec, "abc"))
    names = [t["name"] for t in data["topics"]]
    assert "Unbrauchbar" not in names and len(names) == 4
    ids = {t["name"]: t["id"] for t in data["topics"]}
    edges = {(e["from"], e["to"]) for e in data["edges"]}
    # k3 hing von k4 ab; k4 fällt weg, seine Voraussetzung k2 bleibt erhalten (war schon da)
    assert (ids["Brüche verstehen"], ids["Brüche erweitern"]) in edges
    assert (ids["Brüche erweitern"], ids["Ungleichnamige Brüche addieren"]) in edges
    assert all(a != b for a, b in edges)                       # Selbstkante k5 -> k5 entfernt
    assert "https://" not in json.dumps(data)                  # Links entfernt
    per_topic = {}
    for q in data["questions"]:
        per_topic.setdefault(q["topic"], []).append(q)
    assert all(len(v) == 4 for v in per_topic.values())        # zwei kaputte Aufgaben pro Thema verworfen
    assert data["topics"][0]["grade"] == 5 and data["title"] == "Brüche addieren"


def test_not_school_topic():
    import asyncio
    with pytest.raises(GenerationError) as e:
        asyncio.run(generate_path(FakeCompleter({"error": "not_school_topic"}), PathSpec("math", 6, "x"), "p"))
    assert e.value.code == "paths.not_school"


def test_parse_json_and_question_checks():
    assert parse_json('Klar! {"a": 1} Viel Spaß') == {"a": 1}
    assert parse_json("kein json") is None
    qs = clean_questions({"questions": [
        {"type": "numeric", "prompt": "2,5 + 1 = ?", "answer": "3.5"},
        {"type": "numeric", "prompt": "1.250 + 0 = ?", "answer": "1.250"},     # Dezimalpunkt, kein Tausender
        {"type": "choice", "prompt": "Gleiche Optionen", "answer": "A",
         "choices": [{"key": "A", "text": "x"}, {"key": "B", "text": "X"}]},
        {"type": "self", "prompt": "Offene Frage", "answer": "..."},
    ]}, "t1", "de")
    assert [q["prompt"] for q in qs] == ["2,5 + 1 = ?", "1.250 + 0 = ?"]


def test_path_flow(app_parts):
    cfg, fake = app_parts
    with TestClient(create_app(cfg, completer=fake)) as c:
        fam, parent, mia, ben = setup(c)
        assert c.get("/api/meta").json()["aiPaths"] is True
        r = c.post(f"/api/children/{mia}/paths", headers=fam,
                   json={"subject": "math", "goal": "Wir schreiben bald eine Arbeit über Brüche addieren"})
        assert r.status_code == 200, r.text
        pid = r.json()["id"]
        p = wait_ready(c, mia, pid, fam)
        assert p["status"] == "ready" and p["title"] == "Brüche addieren" and p["topicCount"] == 4
        assert [u["unit"] for u in p["units"]] == ["Grundlagen", "Addieren"]
        assert {lang for _, lang in fake.calls} == {"de"}

        tid = p["units"][1]["topics"][0]["id"]
        assert c.get(f"/api/children/{mia}/topics/{tid}", headers=fam).status_code == 200
        # anderes Kind und öffentliche Endpunkte sehen den Lernpfad nicht
        assert c.get(f"/api/children/{ben}/topics/{tid}", headers=fam).status_code == 404
        assert c.get(f"/api/topics/{tid}").status_code == 404
        assert all(t["id"] != tid for t in c.get("/api/topics/search?q=Brüche").json())
        assert c.get(f"/api/children/{ben}/paths/{pid}", headers=fam).status_code == 404

        home = c.get(f"/api/children/{mia}/home", headers=fam).json()
        assert home["paths"][0]["id"] == pid
        assert any(x.get("path") == pid for x in home["plan"])

        # Einstufungstest über den ganzen Lernpfad
        d = c.post(f"/api/children/{mia}/diagnoses", headers=fam, json={"path": pid}).json()
        steps = 0
        while not d["done"]:
            q = d["item"]["question"]
            ref = c.app.state.content.questions[q["id"]].answer
            d = c.post(f"/api/children/{mia}/diagnoses/{d['id']}/answer", headers=fam,
                       json={"questionId": q["id"], "answer": ref}).json()
            steps += 1
            assert steps < 30
        assert d["path"] == pid and d["summary"]["counts"]["mastered"] == 4
        assert steps == 4 and len(d["summary"]["tested"]) == 4      # jedes Thema direkt geprüft
        assert c.get(f"/api/children/{mia}/paths/{pid}", headers=fam).json()["diagnosed"] is True

        rep = c.get(f"/api/family/children/{mia}/report", headers=parent).json()
        assert rep["paths"][0]["id"] == pid and rep["schoolText"] == "Gymnasium, Nordrhein-Westfalen"

        # nach einem Neustart sind die Lernpfade wieder da
    with TestClient(create_app(cfg, completer=fake)) as c2:
        assert pid in c2.app.state.content.paths
        assert c2.get(f"/api/children/{mia}/paths/{pid}", headers=fam).json()["topicCount"] == 4
        assert c2.request("DELETE", f"/api/children/{mia}/paths/{pid}", headers=fam).json()["deleted"]
        assert pid not in c2.app.state.content.paths and tid not in c2.app.state.content.topics
        assert c2.get(f"/api/children/{mia}/diagnoses", headers=fam).json() == []


def test_path_rules(app_parts):
    cfg, fake = app_parts
    with TestClient(create_app(cfg, completer=fake)) as c:
        fam, parent, mia, _ = setup(c)
        r = c.post(f"/api/children/{mia}/paths", headers=fam, json={"subject": "math", "goal": "Ruf mich an: 0176 12345678"})
        assert r.status_code == 400 and r.json()["detail"]["code"] == "safety.pii"
        assert c.post(f"/api/children/{mia}/paths", headers=fam, json={"subject": "kochen", "goal": "Brüche"}).status_code == 400
        c.patch("/api/family/settings", headers=parent, json={"childPaths": False})
        r = c.post(f"/api/children/{mia}/paths", headers=fam, json={"subject": "math", "goal": "Brüche"})
        assert r.status_code == 403 and r.json()["detail"]["code"] == "paths.child_not_allowed"
        assert c.post(f"/api/children/{mia}/paths", headers=parent, json={"subject": "math", "goal": "Brüche"}).status_code == 200
        c.patch("/api/family/settings", headers=parent, json={"aiTutor": False})
        r = c.post(f"/api/children/{mia}/paths", headers=parent, json={"subject": "math", "goal": "Brüche"})
        assert r.status_code == 403 and r.json()["detail"]["code"] == "paths.ai_off"


def test_paths_disabled_without_ai(tmp_path):
    cfg = make_settings(tmp_path, commercial=True)
    with TestClient(create_app(cfg)) as c:
        fam, _, mia, _ = setup(c)
        assert c.get("/api/meta").json()["aiPaths"] is False
        r = c.post(f"/api/children/{mia}/paths", headers=fam, json={"subject": "math", "goal": "Brüche"})
        assert r.status_code == 503 and r.json()["detail"]["code"] == "paths.disabled"


def test_failed_generation_can_be_retried(tmp_path):
    cfg = make_settings(tmp_path, commercial=True)
    fake = FakeCompleter({"error": "not_school_topic"})
    with TestClient(create_app(cfg, completer=fake)) as c:
        fam, _, mia, _ = setup(c)
        pid = c.post(f"/api/children/{mia}/paths", headers={**fam, "X-Lang": "en"},
                     json={"subject": "other", "goal": "Videospiele"}).json()["id"]
        p = wait_ready(c, mia, pid, {**fam, "X-Lang": "en"})
        assert p["status"] == "failed" and p["errorCode"] == "paths.not_school"
        assert p["error"].startswith("I can't make a learning path")
        fake.outline = OUTLINE
        assert c.post(f"/api/children/{mia}/paths/{pid}/retry", headers=fam).json()["status"] == "queued"
        assert wait_ready(c, mia, pid, fam)["status"] == "ready"


@pytest.mark.parametrize("lang,text", [("de", "Bitte zuerst anmelden."), ("en", "Please sign in first."),
                                       ("zh", "请先登录")])
def test_error_language(tmp_path, lang, text):
    cfg = make_settings(tmp_path, commercial=True)
    with TestClient(create_app(cfg)) as c:
        r = c.get("/api/family", headers={"X-Lang": lang})
        assert r.status_code == 401 and r.json()["detail"] == {"code": "auth.login_required", "message": text}
        r = c.get("/api/family", headers={"Accept-Language": "zh-CN,zh;q=0.9"})
        assert r.json()["detail"]["message"] == "请先登录"


def test_child_language_and_profile(tmp_path):
    cfg = make_settings(tmp_path, commercial=True)
    with TestClient(create_app(cfg)) as c:
        fam, parent, mia, ben = setup(c)
        kids = {k["id"]: k for k in c.get("/api/family", headers=fam).json()["children"]}
        assert kids[mia]["lang"] == "de" and kids[mia]["state"] == "NW" and kids[mia]["school"] == "gymnasium"
        assert c.patch(f"/api/family/children/{ben}", headers=parent, json={"lang": "zh"}).json()["settings"]["lang"] == "zh"
        assert c.patch(f"/api/family/children/{ben}", headers=parent, json={"state": "XX"}).status_code == 400
        assert c.patch(f"/api/family/children/{ben}", headers=parent, json={"lang": "fr"}).status_code == 422
        home = c.get(f"/api/children/{ben}/home", headers={**fam, "X-Lang": "zh"}).json()
        assert home["gradeLabel"] == "4 年级" and home["plan"][0]["why"] in ("准备好了，可以学新内容",)
        # Praise in der Sprache der Anfrage
        tid = home["plan"][0]["topic"]
        q = c.post(f"/api/children/{ben}/practice/{tid}/next", headers=fam).json()["question"]
        ref = c.app.state.content.questions[q["id"]].answer
        r = c.post(f"/api/children/{ben}/attempts", headers={**fam, "X-Lang": "en"},
                   json={"questionId": q["id"], "answer": ref}).json()
        assert r["message"] in ("Correct", "That's right", "Well done")
