"""Prüft jede Aufgabe des eigenen Mathe-Pakets: drei Sprachen vollständig, Musterlösung wird als richtig bewertet."""
import re

import pytest

from lernself.i18n import use_lang
from lernself.judge import judge


def _typed(answer: str, lang: str) -> str:
    """So würde ein Kind die Musterlösung eintippen."""
    if lang != "de":
        return answer.replace(",", ";") if re.fullmatch(r"\d+,\d+", answer) else answer
    if re.fullmatch(r"\d+,\d+", answer):          # Ergebnis und Rest
        return answer.replace(",", ";")
    return answer.replace(".", ",")               # Dezimalkomma


@pytest.fixture(scope="module")
def questions(demo_store):
    qs = [q for q in demo_store.questions.values() if q.id.startswith("lsm_")]
    assert len(qs) >= 300
    return qs


def test_every_question_is_complete_in_three_languages(questions):
    for q in questions:
        for field in (q.prompt_, q.explanation_):
            assert isinstance(field, dict), q.id
            for lang in ("de", "en", "zh"):
                assert str(field.get(lang, "")).strip(), (q.id, lang)
        if q.type == "choice":
            keys = [c["key"] for c in q.choices_]
            assert q.answer_ in keys, q.id
            for c in q.choices_:
                if isinstance(c["text"], dict):
                    assert all(c["text"].get(lang) for lang in ("de", "en", "zh")), q.id


def test_reference_answers_are_judged_correct(questions):
    failed = []
    for q in questions:
        if q.type in ("self",):
            continue
        for lang in ("de", "en", "zh"):
            with use_lang(lang):
                ans = q.answer if q.type == "choice" else _typed(q.answer, lang)
                if not judge(q, ans).correct:
                    failed.append((q.id, lang, ans))
    assert not failed, failed[:10]


def test_no_duplicate_prompts_per_topic(questions):
    seen = {}
    for q in questions:
        key = (q.topic, q.prompt_["de"])
        assert key not in seen, (q.id, seen.get(key))
        seen[key] = q.id


def test_german_prompts_use_german_number_format(questions):
    for q in questions:
        de, en = q.prompt_["de"], q.prompt_["en"]
        assert not re.search(r"\d\.\d", de), (q.id, de)         # kein Dezimalpunkt im deutschen Text
        assert "×" not in de and "÷" not in de, (q.id, de)
        assert not re.search(r"\d,\d{1,2}(?!\d)", en) or "remainder" in en or ";" in en, (q.id, en)
