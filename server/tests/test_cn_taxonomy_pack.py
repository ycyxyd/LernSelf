"""Kern cn-math-taxonomy: vollständiger Import (alle Fächer, Bilder, Diagnosefragen) und Musterlösungen werden als richtig bewertet."""
import collections
import json

import pytest
from conftest import CN_PACKS, HAS_CN

from lernself.i18n import use_lang
from lernself.judge import judge

pytestmark = pytest.mark.skipif(not HAS_CN, reason="cn-taxonomy ist nicht importiert")

SUBJECTS = {"math", "english", "chinese", "physics", "morality", "science", "history", "biology", "geography",
            "politics", "chemistry"}


@pytest.fixture(scope="module")
def raw():
    d = CN_PACKS / "cn-taxonomy"
    return {n: json.loads((d / f"{n}.json").read_text(encoding="utf-8")) for n in ("pack", "topics", "questions")}


def test_all_subjects_imported_and_none_folded_into_math(raw):
    by = collections.Counter(t["subject"] for t in raw["topics"])
    assert set(by) == SUBJECTS
    assert not raw["pack"].get("skipped")
    # Präfix und Fach passen zusammen: kein Fremdthema als Mathe
    assert all(t["id"].startswith("cnm_") for t in raw["topics"] if t["subject"] == "math")


def test_diagnostic_questions_and_choice_figures_kept(raw):
    math = [t for t in raw["topics"] if t["subject"] == "math"]
    assert sum(1 for t in math if t.get("diagnostic")) == len(math)
    assert any(c.get("figure") for q in raw["questions"] for c in q.get("choices", []))
    assert any(q.get("hideChoiceText") for q in raw["questions"])


def test_every_topic_has_questions(raw):
    per = collections.Counter(q["topic"] for q in raw["questions"])
    assert all(per[t["id"]] > 0 for t in raw["topics"])


def test_reference_answers_are_judged_correct(cn_store):
    bad = []
    with use_lang("zh"):
        for q in cn_store.questions.values():
            if q.type == "self":
                continue
            if not judge(q, q.answer).correct:
                bad.append(q.id)
    assert not bad, f"{len(bad)} Musterlösungen falsch bewertet, z. B. {bad[:10]}"


def test_choice_figures_reach_the_learner(cn_store):
    q = next(q for q in cn_store.questions.values() if q.hide_choice_text)
    out = q.for_learner()
    assert out["hideChoiceText"] is True
    assert any("figure" in c for c in out["choices"])
