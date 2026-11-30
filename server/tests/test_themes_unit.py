"""Komponententests M2: Stufe und Stil."""
import pytest

from lernself import themes as T


@pytest.mark.parametrize("grade,style", [(1, "insel"), (3, "insel"), (4, "inseln"), (6, "inseln"), (7, "neon"), (13, "neon")])
def test_default_style_follows_the_stage(grade, style):
    assert T.default_style(grade) == style


def test_chosen_style_is_kept_when_it_fits_the_stage():
    assert T.resolve_style(2, "weltall") == "weltall"
    assert T.resolve_style(5, "sterne") == "sterne"
    assert T.resolve_style(9, "tusche") == "tusche"


def test_style_from_another_stage_falls_back_to_default():
    # nach dem Wechsel von Klasse 3 auf 4 passt "weltall" nicht mehr
    assert T.resolve_style(4, "weltall") == "inseln"
    assert T.resolve_style(8, "eis") == "neon"
    assert T.resolve_style(2, "tusche") == "insel"


@pytest.mark.parametrize("bad", [None, "", "gibtsnicht", "NEON", "../x"])
def test_unknown_style_falls_back(bad):
    assert T.resolve_style(9, bad) == "neon"
    assert T.is_valid(9, bad) is False


def test_every_stage_has_at_least_three_styles_and_a_buddy():
    for stage, styles in T.STYLES.items():
        assert len(styles) >= 3 and len(set(styles)) == len(styles)
        assert stage in T.BUDDY


def test_style_ids_are_unique_across_stages():
    all_ids = [s for v in T.STYLES.values() for s in v]
    assert len(all_ids) == len(set(all_ids))


def test_theme_info_shape():
    info = T.theme_info(5, "eis")
    assert info == {"stage": 2, "style": "eis", "styles": ["inseln", "sterne", "eis"], "buddy": "teacher"}
