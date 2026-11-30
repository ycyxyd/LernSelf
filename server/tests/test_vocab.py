"""Vokabeln: Wortlisten, Wiederholungsabstände, Tagesaufgaben, API."""
import time
from pathlib import Path

import pytest

from lernself import vocab as V
from test_api import client, family  # noqa: F401  （client 是 fixture）

ROOT = Path(__file__).resolve().parents[2]
ROOT_VOCAB = ROOT / "content" / "vocab"
CN_VOCAB = ROOT / "editions" / "cn" / "vocab"


@pytest.fixture(scope="module")
def vs():
    """Chinesische Ausgabe: ECDICT 小学/中考/高考."""
    return V.VocabStore(CN_VOCAB, commercial=True)


@pytest.fixture(scope="module")
def de():
    """Dreisprachige Ausgabe: Englisch-Deutsch für deutsche Schulen."""
    return V.VocabStore(ROOT_VOCAB, commercial=True)


def test_german_pack(de):
    from lernself.i18n import use_lang
    assert set(de.books) == {"gs", "k56", "k78", "k910"}
    assert de.packs["lernself-englisch"]["license"]["commercial"] is True
    gs, k56 = de.books["gs"].words, de.books["k56"].words
    assert len(gs) > 250 and k56[:len(gs)] == gs                 # Klasse 5 beginnt mit dem Grundschulwortschatz
    assert de.default_book(3) == "gs" and de.default_book(6) == "k56"
    assert de.default_book(8) == "k78" and de.default_book(12) == "k910"
    with use_lang("de"):
        w = de.words["child"].public()
        assert w["gloss"] == "n. Kind" and {"label": "Plural", "value": "children"} in w["forms"]
        assert de.words["light"].public()["forms"] == [{"label": "Komparativ", "value": "lighter"},
                                                       {"label": "Superlativ", "value": "lightest"}]
    with use_lang("zh"):
        # ohne chinesische Bedeutung: deutsche Bedeutung, chinesische Bezeichnungen der Wortformen
        w = de.words["child"].public()
        assert w["gloss"] == "n. Kind" and w["forms"][0]["label"] == "复数"
    for w in de.words.values():
        assert w.senses and all(t for _, t in w.senses), w.id
    assert de.books["gs"].new_task == "choice" and de.books["k78"].new_task == "spell"
    assert de.books["gs"].public()["voice"] == "en-GB"


def test_german_session_choices_are_german(de):
    from lernself.i18n import use_lang
    with use_lang("de"):
        s = de.build_session(de.books["gs"], {}, daily_new=6, seed="x")
        assert s["items"][0]["tasks"] == ["card", "choice"]
        for i in s["items"]:
            assert len(i["choices"]) == 4 and i["word"]["gloss"] in i["choices"]


def test_pack_loads_in_commercial_mode(vs):
    # ECDICT 是 MIT 许可，商用模式下也能加载
    assert set(vs.books) == {"primary", "zk", "gk"}
    assert len(vs.books["primary"].words) == 600
    assert len(vs.books["zk"].words) > 1500 and len(vs.books["gk"].words) > 3500
    assert vs.packs["ecdict-school"]["license"]["spdx"] == "MIT"


def test_entries_are_clean(vs):
    for w in vs.words.values():
        for pos, text in w.senses:
            assert "[" not in text, w.id          # 没有 [计] [医] 这类专业标签
            assert text
        assert "ә" not in w.phonetic and "'" not in w.phonetic and ":" not in w.phonetic
    be = vs.words["be"]
    assert be.senses[0][0] == "v." and "后端" not in be.senses[0][1]
    assert be.forms["过去式"] == "was"
    assert vs.words["child"].forms["复数"] == "children"
    from lernself.i18n import use_lang
    with use_lang("zh"):
        assert {"label": "过去式", "value": "was"} in be.public()["forms"]


def test_books_are_frequency_ordered(vs):
    zk = vs.books["zk"].words
    ranks = [vs.words[w].rank for w in zk]
    assert ranks == sorted(ranks)
    assert vs.books["primary"].words == zk[:600]


def test_default_book_by_grade(vs):
    assert vs.default_book(3) == "primary"
    assert vs.default_book(8) == "zk"
    assert vs.default_book(11) == "gk"


def test_spaced_repetition_schedule():
    now = time.mktime((2026, 11, 7, 18, 0, 0, 0, 0, -1))
    today = V.day_start(now)
    st = V.apply_result(None, "apple", "good", now)
    assert st.step == 1 and st.due == today + V.DAY and st.first_at == now
    for expected_step in range(2, 6):
        st = V.apply_result(st, "apple", "good", st.due + 3600)
        assert st.step == expected_step
    assert st.mastered
    st = V.apply_result(st, "apple", "again", st.due + 3600)
    assert st.step == 0 and not st.mastered and st.lapses == 1 and st.wrong == 1
    assert st.due == V.day_start(st.last_at) + V.DAY       # 答错：明天再来
    st = V.apply_result(st, "apple", "hard", st.due + 60)
    assert st.step == 1                                     # 吃力：不升级，但至少 1 天后
    with pytest.raises(ValueError):
        V.apply_result(st, "apple", "maybe")


def test_session_mixes_due_reviews_and_new_words(vs):
    now = time.time()
    book = vs.books["zk"]
    states = {}
    old = now - 3 * V.DAY
    for wid in book.words[:5]:
        states[wid] = V.apply_result(None, wid, "good", old)       # 昨天到期
    s = vs.build_session(book, states, daily_new=8, now=now, seed="t")
    kinds = [i["kind"] for i in s["items"]]
    assert kinds == ["review"] * 5 + ["new"] * 8                  # 先复习，再学新词
    new_ids = [i["word"]["id"] for i in s["items"] if i["kind"] == "new"]
    assert new_ids == book.words[5:13]                            # 新词按词书顺序
    for i in s["items"]:
        if "choice" in i["tasks"]:
            assert len(i["choices"]) == 4 and i["word"]["gloss"] in i["choices"]
            assert len(set(i["choices"])) == 4
    assert s["items"][-1]["tasks"] == ["card", "spell"]


def test_new_words_capped_per_day(vs):
    now = time.time()
    book = vs.books["primary"]
    states = {w: V.apply_result(None, w, "good", now - 60) for w in book.words[:7]}   # 今天已学 7 个
    s = vs.build_session(book, states, daily_new=10, now=now, seed="t")
    assert s["newCount"] == 3 and s["reviewCount"] == 0
    assert s["items"][0]["tasks"] == ["card", "choice"]          # 小学词书：新词用选择题检验


def test_vocab_api_flow(client):
    fam, parent, cid = family(client)
    o = client.get(f"/api/children/{cid}/vocab", headers=fam).json()
    assert o["book"]["id"] == "gs" and o["today"]["newLeft"] == 10   # Klasse 2: Grundschulwortschatz
    s = client.post(f"/api/children/{cid}/vocab/session", headers=fam).json()
    assert s["newCount"] == 10 and len(s["items"]) == 10
    words = [i["word"]["id"] for i in s["items"]]
    for i, wid in enumerate(words):
        r = client.post(f"/api/children/{cid}/vocab/review", headers=fam,
                        json={"wordId": wid, "result": "again" if i < 2 else "good", "mode": "choice", "kind": "new"})
        assert r.status_code == 200
    o = client.get(f"/api/children/{cid}/vocab", headers=fam).json()
    assert o["today"]["newDone"] == 10 and o["today"]["newLeft"] == 0
    assert o["totals"]["learned"] == 10 and o["totals"]["wrong"] == 2
    again = client.post(f"/api/children/{cid}/vocab/session", headers=fam).json()
    assert again["items"] == []                                    # 今天的任务做完了
    wrong = client.get(f"/api/children/{cid}/vocab/words?list=wrong", headers=fam).json()
    assert [w["id"] for w in wrong] and set(w["id"] for w in wrong) == set(words[:2])
    assert client.get(f"/api/children/{cid}/vocab/words?list=x", headers=fam).status_code == 400
    # 背单词也算学习时长和连续天数
    home = client.get(f"/api/children/{cid}/home", headers=fam).json()
    assert home["streak"] == 1 and home["minutesToday"] >= 1 and home["vocab"]["newLeft"] == 0
    # 家长报告
    rep = client.get(f"/api/family/children/{cid}/report", headers=parent).json()
    assert rep["vocab"]["weekReviews"] == 10 and rep["vocab"]["totals"]["wrong"] == 2
    # 导出包含背单词数据
    exp = client.get("/api/family/export", headers=parent).json()
    assert len(exp["children"][0]["vocab"]) == 10 and len(exp["children"][0]["vocabLog"]) == 10


def test_vocab_settings_and_validation(client):
    fam, parent, cid = family(client)
    assert client.patch(f"/api/family/children/{cid}", headers=parent, json={"vocabBook": "nope"}).status_code == 400
    assert client.patch(f"/api/family/children/{cid}", headers=fam, json={"vocabBook": "k78"}).status_code in (401, 403)
    r = client.patch(f"/api/family/children/{cid}", headers=parent, json={"vocabBook": "k78", "vocabDaily": 5})
    assert r.status_code == 200 and r.json()["settings"]["vocabBook"] == "k78"
    s = client.post(f"/api/children/{cid}/vocab/session", headers=fam).json()
    assert s["book"]["id"] == "k78" and s["newCount"] == 5
    bad = client.post(f"/api/children/{cid}/vocab/review", headers=fam, json={"wordId": "zzzz", "result": "good"})
    assert bad.status_code == 404
    bad = client.post(f"/api/children/{cid}/vocab/review", headers=fam, json={"wordId": "be", "result": "perfect"})
    assert bad.status_code == 422
    other_fam, _, _ = family(client, email="other@example.de")
    assert client.get(f"/api/children/{cid}/vocab", headers=other_fam).status_code == 404


def test_vocab_respects_time_limit(client, monkeypatch):
    fam, parent, cid = family(client)
    client.patch(f"/api/family/children/{cid}", headers=parent, json={"dailyMinutes": 15})
    store = client.app.state.store
    t0 = time.time() - 20 * 60
    import lernself.api as api_module
    real_date = api_module.date

    class TestDate(real_date):
        @classmethod
        def today(cls):
            return real_date.fromtimestamp(t0)

    monkeypatch.setattr(api_module, "date", TestDate)
    for i in range(12):                                  # 每 100 秒复习一个词，共约 20 分钟
        st = V.apply_result(None, f"w{i}", "good", t0 + i * 100)
        store.save_vocab(cid, st, "good", "card", "new")
    assert client.post(f"/api/children/{cid}/vocab/session", headers=fam).status_code == 423
