"""Komponententests M1: Regeln für XP, Level, Blumen und Medaillen (ohne Datenbank)."""
import pytest

from lernself import rewards as R


def test_level_thresholds_match_design():
    assert [R.level_threshold(n) for n in (1, 2, 3, 4, 5)] == [0, 100, 300, 600, 1000]


@pytest.mark.parametrize("xp,level", [(0, 1), (99, 1), (100, 2), (299, 2), (300, 3), (599, 3), (600, 4), (5000, 10), (5499, 10), (5500, 11)])
def test_level_for(xp, level):
    assert R.level_for(xp) == level


def test_level_progress_is_consistent():
    p = R.level_progress(450)
    assert p == {"level": 3, "xp": 450, "floor": 300, "ceil": 600, "into": 150, "span": 300}


def test_level_never_decreases_with_more_xp():
    last = 1
    for xp in range(0, 3000, 7):
        lv = R.level_for(xp)
        assert lv >= last
        last = lv


def test_xp_for_answer_values():
    assert R.xp_for_answer(True, False, 1) == R.XP_CORRECT
    assert R.xp_for_answer(True, True, 1) == R.XP_SELF_CHECK
    assert R.xp_for_answer(False, False, 0) == R.XP_EFFORT
    assert R.xp_for_answer(None, False, 0) == 0


def test_streak_bonus_starts_at_three_in_a_row():
    assert R.xp_for_answer(True, False, 2) == R.XP_CORRECT
    assert R.xp_for_answer(True, False, 3) == R.XP_CORRECT + R.XP_STREAK_BONUS


def test_wrong_answer_never_negative_and_still_gives_effort():
    assert R.xp_for_answer(False, False, 0) > 0
    assert R.xp_for_answer(False, True, 0) > 0


def test_correct_in_row_counts_from_newest():
    assert R.correct_in_row([1, 1, 0, 1]) == 2
    assert R.correct_in_row([0, 1, 1]) == 0
    assert R.correct_in_row([]) == 0
    assert R.correct_in_row([1, None, 1]) == 1


@pytest.mark.parametrize("n,expected", [(0, False), (1, False), (4, False), (5, True), (6, False), (10, True)])
def test_round_completed(n, expected):
    assert R.round_completed(n) is expected


def test_no_medals_for_new_child():
    assert R.earned_medals(R.Stats()) == []


def test_bronze_by_topics_or_by_diagnosis():
    assert "bronze_bunny" in R.earned_medals(R.Stats(mastered_topics=5))
    assert "bronze_bunny" not in R.earned_medals(R.Stats(mastered_topics=4))
    assert "bronze_bunny" in R.earned_medals(R.Stats(diagnoses_done=1))


def test_silver_by_unit_or_seven_days():
    assert "silver_bird" in R.earned_medals(R.Stats(units_mastered=1))
    assert "silver_bird" in R.earned_medals(R.Stats(streak_days=7))
    assert "silver_bird" not in R.earned_medals(R.Stats(streak_days=6))


def test_gold_by_grade_or_thirty_days():
    assert "gold_angel" in R.earned_medals(R.Stats(grades_mastered=1))
    assert "gold_angel" in R.earned_medals(R.Stats(streak_days=30))
    assert "gold_angel" not in R.earned_medals(R.Stats(streak_days=29))


def test_word_stickers_are_cumulative():
    assert [m for m in R.earned_medals(R.Stats(words_learned=200)) if m.startswith("words_")] == ["words_50", "words_200"]


def test_medal_progress_is_capped_at_need():
    m = next(x for x in R.MEDALS if x.id == "bronze_bunny")
    assert R.medal_progress(m, R.Stats(mastered_topics=3)) == {"have": 3, "need": 5}
    assert R.medal_progress(m, R.Stats(mastered_topics=9)) == {"have": 5, "need": 5}


def test_medal_ids_are_unique_and_known_tiers():
    assert len(set(R.MEDAL_IDS)) == len(R.MEDAL_IDS)
    assert {m.tier for m in R.MEDALS} <= {"bronze", "silver", "gold", "sticker"}


@pytest.mark.parametrize("grade,stage", [(1, 1), (3, 1), (4, 2), (6, 2), (7, 3), (13, 3)])
def test_stage_for_grade(grade, stage):
    assert R.stage_for_grade(grade) == stage
