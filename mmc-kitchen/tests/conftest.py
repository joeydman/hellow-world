import gzip
import json
from pathlib import Path

import pytest

FIX = Path(__file__).parent / "fixtures"


def load_fixture(rel: str) -> str:
    return json.loads(gzip.decompress((FIX / rel).read_bytes()))["text"]


@pytest.fixture(scope="session")
def menu_html():
    return load_fixture("mmc/menu-2026-12-05.json.gz")
