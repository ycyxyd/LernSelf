"""Integrationstests M2: Stil über die API."""
from test_api import client, family


def test_child_brief_carries_theme_with_stage_default(client):
    fam, _, cid = family(client)          # Klasse 2
    brief = client.get("/api/family", headers=fam).json()["children"][0]
    assert brief["theme"] == {"stage": 1, "style": "insel", "styles": ["insel", "meer", "weltall"], "buddy": "animal"}


def test_child_can_choose_a_valid_style_and_it_persists(client):
    fam, _, cid = family(client)
    r = client.put(f"/api/children/{cid}/style", headers=fam, json={"style": "weltall"})
    assert r.status_code == 200 and r.json()["style"] == "weltall"
    brief = client.get("/api/family", headers=fam).json()["children"][0]
    assert brief["theme"]["style"] == "weltall"
    assert client.get(f"/api/children/{cid}/home", headers=fam).json()["child"]["theme"]["style"] == "weltall"


def test_style_of_another_stage_is_rejected(client):
    fam, _, cid = family(client)
    for bad in ("tusche", "eis", "gibtsnicht"):
        assert client.put(f"/api/children/{cid}/style", headers=fam, json={"style": bad}).status_code == 400


def test_style_falls_back_after_moving_to_next_stage(client):
    fam, parent, cid = family(client)
    client.put(f"/api/children/{cid}/style", headers=fam, json={"style": "weltall"})
    r = client.patch(f"/api/family/children/{cid}", headers=parent, json={"grade": 4})
    assert r.status_code == 200, r.text
    theme = client.get("/api/family", headers=fam).json()["children"][0]["theme"]
    assert theme["stage"] == 2 and theme["style"] == "inseln" and theme["buddy"] == "teacher"


def test_style_of_foreign_child_is_not_found(client):
    fam, _, cid = family(client)
    other, _, _ = family(client, "other@example.de")
    assert client.put(f"/api/children/{cid}/style", headers=other, json={"style": "meer"}).status_code == 404
