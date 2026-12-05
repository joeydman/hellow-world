"""Tracker food database (AUSNUT 2023 + AFCD R3). Values checked against the FSANZ files."""
import json

import pytest

from mmck.sources.foods import KEYS, OUT


@pytest.fixture(scope="module")
def db():
    if not OUT.exists():
        pytest.skip("run `mmck foods` first")
    return json.loads(OUT.read_text())


def food(db, name):
    return next(dict(zip(KEYS, f[3])) | {"id": f[0], "name": f[1]} for f in db["foods"] if f[1] == name)


def test_counts(db):
    assert db["counts"]["ausnut"] == 3741
    assert len(db["foods"]) >= 4000
    assert len({f[0] for f in db["foods"]}) == len(db["foods"])  # ids unique


def test_known_values(db):
    egg = food(db, "Egg, chicken, whole, raw")
    assert egg["p"] == 12.6 and egg["chol"] == 488 and egg["kj"] == 533
    assert db["measures"][egg["id"]] == [["1 egg", 51.0]]
    pizza = food(db, "Pizza, cheese, takeaway")
    assert ["1 slice", 70.0] in db["measures"][pizza["id"]]


def test_units_and_ranges(db):
    for fid, name, _, v in db["foods"]:
        n = dict(zip(KEYS, v))
        if n["tf"] is not None:
            assert n["tf"] < 10, (name, "trans fat should be in g per 100 g")
        if n["kj"] is not None:
            assert 0 <= n["kj"] <= 3800, name
        for k in ("p", "f", "c", "fb"):
            if n[k] is not None:
                assert 0 <= n[k] <= 100, (name, k)
        if n["sf"] is not None and n["f"] is not None:
            assert n["sf"] <= n["f"] + 0.5, name
