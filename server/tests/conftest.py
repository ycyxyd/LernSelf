import os
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "server"))

from lernself.config import Settings  # noqa: E402
from lernself.content import ContentStore  # noqa: E402

PACKS = ROOT / "content" / "packs"
CN_PACKS = ROOT / "editions" / "cn" / "packs"
HAS_CN = (CN_PACKS / "cn-taxonomy" / "pack.json").exists()


@pytest.fixture(scope="session")
def demo_store() -> ContentStore:
    return ContentStore(PACKS, commercial=True)   # dreisprachiges eigenes Mathe-Paket


@pytest.fixture(scope="session")
def cn_store() -> ContentStore:
    if not HAS_CN:
        pytest.skip("cn-taxonomy ist nicht importiert")
    return ContentStore(CN_PACKS, commercial=False)


def make_settings(tmp_path: Path, commercial: bool = True, **env: str) -> Settings:
    for k, v in env.items():
        os.environ[k] = v
    s = Settings(data_dir=tmp_path, packs_dir=PACKS, commercial=commercial, secret="test-secret")
    return s
