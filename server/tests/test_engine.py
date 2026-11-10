import random

import pytest

from lernself import diagnosis as D
from lernself import mastery as M
from lernself.judge import judge, parse_number
from lernself.content import Question


def q(**kw):
    base = dict(id="x_q1", topic="x", level=1, type="numeric", prompt_="", answer_="")
    for k in ("prompt", "answer", "choices", "accept", "explanation"):
        if k in kw:
            kw[k + "_"] = kw.pop(k)
    base.update(kw)
    return Question(**base)


# ---------------------------------------------------------------- 判题

@pytest.mark.parametrize("text,ok", [("3/8", True), ("0.375", True), ("６/１６", True), ("3/9", False), ("", False)])
def test_numeric_fraction(text, ok):
    assert judge(q(answer="3/8"), text).correct is ok


def test_numeric_list_unordered():
    item = q(answer="-3，-1/2", unordered=True)
    assert judge(item, "-0.5, -3").correct
    assert not judge(item, "-3").correct


def test_numeric_units_and_percent():
    assert parse_number("20 m/s") == 20
    assert parse_number("30°") == 30
    item = q(answer="50", percent=True)
    assert judge(item, "50%").correct and judge(item, "50").correct
    assert not judge(item, "0.5").correct


def test_choice_and_short():
    c = q(type="choice", answer="B", choices=[{"key": "A", "text": "1"}, {"key": "B", "text": "2"}])
    assert judge(c, "b").correct and not judge(c, "A").correct
    s = q(type="short", answer="a+b=b+a", accept=["b+a=a+b"])
    assert judge(s, "b + a = a + b").correct
    assert judge(q(type="self", answer="..."), "x").correct is None


@pytest.mark.parametrize("lg", ["de", "en", "zh"])
def test_every_reference_answer_is_accepted(demo_store, lg):
    from lernself.i18n import use_lang
    with use_lang(lg):
        for item in demo_store.questions.values():
            if item.type != "self":
                assert judge(item, item.answer).correct, (lg, item.id)
            assert item.prompt and item.explanation, (lg, item.id)


@pytest.mark.parametrize("lg,text,ok", [
    ("de", "2,5", True), ("de", "2.5", True), ("en", "2.5", True), ("de", "5/2", True),
    ("de", "2,6", False), ("zh", "2.5", True),
])
def test_decimal_comma(lg, text, ok):
    from lernself.i18n import use_lang
    with use_lang(lg):
        assert judge(q(answer="2.5"), text).correct is ok


def test_thousands_and_remainders():
    from lernself.i18n import use_lang
    with use_lang("de"):
        assert judge(q(answer="49000"), "49.000").correct
        assert judge(q(answer="49000"), "49 000").correct
        assert judge(q(answer="0.125"), "0.125").correct          # führende 0: kein Tausenderpunkt
        assert judge(q(answer="5,3"), "5 Rest 3").correct
        assert judge(q(answer="5,3"), "5;3").correct
        assert judge(q(answer="5,3"), "5,3").correct               # zwei Zahlen erwartet: Komma trennt
    with use_lang("en"):
        assert judge(q(answer="49000"), "49,000").correct
        assert judge(q(answer="5,3"), "5 r 3").correct


def test_short_answers_ignore_case_and_eszett():
    from lernself.i18n import use_lang
    with use_lang("de"):
        assert judge(q(type="short", answer="Straße"), "strasse").correct


def test_localized_topics(demo_store):
    from lernself.i18n import use_lang
    t = demo_store.topics["lsm_m13"]
    with use_lang("de"):
        assert t.name == "Brüche verstehen" and t.public()["gradeLabel"] == "Klasse 5"
    with use_lang("en"):
        assert t.name == "Understanding fractions" and t.public()["gradeLabel"] == "Grade 5"
    with use_lang("zh"):
        assert t.name == "分数的初步认识" and t.public()["gradeLabel"] == "5 年级"


def test_cn_reference_answers(cn_store):
    bad = [i.id for i in cn_store.questions.values() if i.type != "self" and not judge(i, i.answer).correct]
    assert bad == []


# ---------------------------------------------------------------- 诊断

def run(store, targets, unknown, budget=15, mode="target"):
    s = D.create(store, targets, mode=mode, budget=budget, seed="t")
    while (item := D.next_item(store, s)) is not None:
        D.apply(store, s, item["topic"] not in unknown)
    return D.summarize(store, s)


def test_diagnosis_all_known(demo_store):
    r = run(demo_store, ["lsm_m14"], set())
    assert r["roots"] == [] and r["path"] == []
    assert r["asked"] <= 3


def test_diagnosis_finds_root(demo_store):
    gap = "lsm_m11"
    unknown = {gap} | set(demo_store.descendants(gap))
    r = run(demo_store, ["lsm_m14"], unknown)
    assert [x["id"] for x in r["roots"]] == [gap]
    path = [x["id"] for x in r["path"]]
    assert path[0] == gap and "lsm_m14" in path
    assert path.index("lsm_m13") < path.index("lsm_m14")


def test_diagnosis_screen_mode(demo_store):
    targets = [t for t in demo_store.topics if demo_store.topics[t].grade == 2]
    unknown = {"lsm_m10", "lsm_m12"}
    r = run(demo_store, targets, unknown, mode="screen", budget=30)
    roots = {x["id"] for x in r["roots"]}
    assert "lsm_m10" in roots
    assert all(x["id"] in unknown for x in r["roots"])


def test_diagnosis_is_resumable_json(demo_store):
    import json
    s = D.create(demo_store, ["lsm_m12"], seed="a")
    D.next_item(demo_store, s)
    s2 = json.loads(json.dumps(s))
    assert D.next_item(demo_store, s2)["question"].id == D.next_item(demo_store, s)["question"].id


def test_diagnosis_on_real_graph(cn_store):
    random.seed(5)
    targets = [t for t, v in cn_store.topics.items() if t.startswith("cnm_") and v.grade == 8]
    on_chain = 0
    for _ in range(20):
        tgt = random.choice(targets)
        anc = [a for a in cn_store.ancestors(tgt) if cn_store.testable(a)]
        if not anc:
            on_chain += 1
            continue
        gap = random.choice(anc)
        unknown = {gap} | set(cn_store.descendants(gap))
        r = run(cn_store, [tgt], unknown, budget=20)
        assert all(x["id"] in unknown for x in r["roots"])  # 不误报
        on_chain += any(x["id"] == gap or x["id"] in cn_store.descendants(gap) for x in r["roots"])
    assert on_chain == 20


# ---------------------------------------------------------------- 掌握度

def test_bkt_moves_in_right_direction():
    assert M.bkt_update(0.5, True, 0.25) > 0.5
    assert M.bkt_update(0.5, False, 0.25) < 0.5


def test_mastery_reaches_review(demo_store):
    st = M.TopicState(topic="lsm_m02")
    item = demo_store.by_topic["lsm_m02"][0]
    for _ in range(8):
        M.record(st, item, True, now=1000.0)
    assert st.p >= M.MASTERED and st.review_step >= 0
    M.record(st, item, False, now=2000.0, context="review")
    assert st.review_step == 0 and st.p <= 0.7


def test_daily_plan(demo_store):
    states = {"lsm_m01": M.TopicState("lsm_m01", p=0.97, review_step=0, next_review=0)}
    plan = M.daily_plan(demo_store, states, grade=1, subjects=["math"], path=["lsm_m03"], now=10.0)
    kinds = [p["kind"] for p in plan]
    assert kinds[0] == "review" and "fix" in kinds and "new" in kinds
    assert len(plan) <= 5


def test_lucky_guess_on_target_needs_confirmation(demo_store):
    # 单目标诊断：目标第一题是选择题并且答对，要再出一道确认题
    tgt = next(t for t in demo_store.topics
               if sum(q.type == "choice" for q in demo_store.by_topic.get(t, [])) >= 1
               and len(demo_store.by_topic.get(t, [])) >= 2)
    s = D.create(demo_store, [tgt], seed="g")
    asked_target = 0
    while (item := D.next_item(demo_store, s)) is not None:
        if item["topic"] == tgt:
            asked_target += 1
        D.apply(demo_store, s, True)
    first = s["asked"][tgt][0]
    if first["g"]:
        assert asked_target == 2
    assert D.summarize(demo_store, s)["targets"][0]["status"] == "mastered"


def test_confirm_failure_is_shaky_not_weak(cn_store):
    tgt = next(t for t in cn_store.topics
               if all(q.type == "choice" for q in cn_store.by_topic.get(t, []))
               and len(cn_store.by_topic.get(t, [])) >= 2)
    s = D.create(cn_store, [tgt], seed="h")
    seen = 0
    while (item := D.next_item(cn_store, s)) is not None:
        ok = True
        if item["topic"] == tgt:
            seen += 1
            ok = seen == 1          # 第一题对，确认题错
        D.apply(cn_store, s, ok)
    assert seen == 2
    assert D.summarize(cn_store, s)["targets"][0]["status"] == "shaky"
