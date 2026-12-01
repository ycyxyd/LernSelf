"""Kern: cn-math-taxonomy (editions/cn/packs) und das eigene Paket (content/packs) zusammen laden."""
import os

import pytest
from conftest import CN_PACKS, HAS_CN, PACKS

from lernself.content import ContentStore

pytestmark = pytest.mark.skipif(not HAS_CN, reason="cn-taxonomy ist nicht importiert")


def both() -> str:
    return os.pathsep.join([str(PACKS), str(CN_PACKS)])


def test_two_dirs_load_cn_taxonomy_as_math_core():
    s = ContentStore(both(), commercial=False)
    assert "cn-taxonomy" in s.packs
    # das eigene Paket ist nur Ersatz (fallback), wenn kein anderes Paket Mathe abdeckt
    assert "lernself-mathe" not in s.packs
    math = [t for t in s.topics.values() if t.subject == "math"]
    assert len(math) > 500   # 827 Mathe-Themen, dazu Englisch, Chinesisch, Physik
    assert {t.grade for t in math} >= {1, 5, 9, 12}


def test_commercial_mode_still_blocks_cn_taxonomy_and_falls_back():
    s = ContentStore(both(), commercial=True)
    assert "cn-taxonomy" not in s.packs
    assert any(b["id"] == "cn-taxonomy" and b["reason"] == "noncommercial" for b in s.blocked)
    assert "lernself-mathe" in s.packs


def test_missing_dir_is_skipped():
    s = ContentStore(os.pathsep.join([str(PACKS), "/gibt/es/nicht"]), commercial=True)
    assert "lernself-mathe" in s.packs
