import json, random, sys, time
import httpx
from pathlib import Path
Q = Path(__file__).resolve().parents[2] / "content/packs/lernself-mathe/questions.json"
B = "http://localhost:8090"
qs = {q["id"]: q for q in json.load(open(Q))["questions"]} \
    if isinstance(json.load(open(Q)), dict) else \
    {q["id"]: q for q in json.load(open(Q))}
c = httpx.Client(base_url=B, timeout=30)
r = c.post("/api/auth/register", json={"email": "familie@example.de", "password": "geheim-12345", "consent": True}); r.raise_for_status()
fam = {"Authorization": "Bearer " + r.json()["token"]}
r = c.post("/api/family/pin", json={"pin": "2580"}, headers=fam); r.raise_for_status()
par = {"Authorization": "Bearer " + r.json()["token"]}
kids = [("Mia", "de", 3), ("Emma", "en", 5), ("小雨", "zh", 8)]
out = {"family": fam["Authorization"][7:], "parent": par["Authorization"][7:], "children": {}}
goals = {"de": "Brüche addieren und subtrahieren", "en": "Adding and subtracting fractions", "zh": "分数的加法和减法"}
random.seed(4)
for nick, lang, av in kids:
    r = c.post("/api/family/children", headers=par, json={"nickname": nick, "avatar": av, "grade": 5, "lang": lang, "state": "NW", "school": "gymnasium"})
    r.raise_for_status(); cid = r.json()["id"] if "id" in r.json() else r.json()["child"]["id"]
    out["children"][lang] = cid
    home = c.get(f"/api/children/{cid}/home", headers=fam).json()
    # Übungen: Themen aus dem Tagesplan und der Karte
    tids = []
    for subj in ("math",):
        m = c.get(f"/api/children/{cid}/map/{subj}/5", headers=fam)
        if m.status_code == 200:
            data = m.json()
            for u in data.get("units", []):
                for t in u.get("topics", []):
                    tids.append(t["id"])
    tids = tids[:6]
    n = 0
    for tid in tids:
        for _ in range(random.randint(3, 6)):
            q = c.post(f"/api/children/{cid}/practice/{tid}/next", headers=fam)
            if q.status_code != 200: break
            q = q.json()["question"]; full = qs.get(q["id"])
            if not full: break
            ok = random.random() < 0.85
            ans = str(full.get("answer", "")) if ok else "999"
            if isinstance(full.get("answer"), list): ans = ",".join(map(str, full["answer"]))
            if full.get("type") == "self":
                c.post(f"/api/children/{cid}/attempts", headers=fam, json={"questionId": q["id"], "selfCorrect": ok}); continue
            c.post(f"/api/children/{cid}/attempts", headers=fam, json={"questionId": q["id"], "answer": ans}); n += 1
    # Vokabeln
    v = c.post(f"/api/children/{cid}/vocab/session", headers=fam, json={})
    if v.status_code == 200:
        words = v.json().get("new", []) or v.json().get("words", [])
        for w in words[:8]:
            c.post(f"/api/children/{cid}/vocab/review", headers=fam, json={"wordId": w["id"], "result": random.choice(["good", "good", "hard"]), "kind": "new"})
    # KI-Lernpfad
    p = c.post(f"/api/children/{cid}/paths", headers=fam, json={"subject": "math", "goal": goals[lang], "grade": 6})
    print(nick, cid, "attempts", n, "tids", len(tids), "path", p.status_code, p.text[:120])
    out["children"][lang + "_path"] = p.json().get("id") or p.json().get("path", {}).get("id")
time.sleep(4)
for lang in ("de", "en", "zh"):
    cid = out["children"][lang]
    ps = c.get(f"/api/children/{cid}/paths", headers=fam).json()
    print(lang, json.dumps(ps)[:300])
json.dump(out, open(sys.argv[1], "w"))
