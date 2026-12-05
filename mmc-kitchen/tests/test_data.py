"""Integrity tests on the committed data. Price tests skip (with the reason) until a local run exists."""
import json

import pytest

from mmck import ingredients as I
from mmck.prices import cup_mismatches
from mmck.snapshot import SNAP
from mmck.sources import afcd


@pytest.fixture(scope="module")
def ing():
    return I.load()


def test_every_ingredient_maps_to_an_afcd_food(ing):
    table = afcd.load()
    missing = [k for k, r in ing.items() if r["afcd_id"] not in table.index]
    assert not missing, f"Not in AFCD R3: {missing}"


def test_proxies_are_explained(ing):
    assert all(r["note"] or r["id"] == "arborio_rice" for r in ing.values() if r["match"] == "proxy")


def test_every_mmc_label_line_is_classified(ing):
    snaps = sorted(SNAP.glob("*/mmc.json"))
    if not snaps:
        pytest.skip("no MMC snapshot")
    mmc = json.loads(snaps[-1].read_text())
    idx, ig = I.alias_index(ing), I.load_ignore()
    un = {i["name"] for p in mmc["singles"] for i in p["page"]["ingredients"]
          if I.classify(i["name"], idx, ig)[0] == "unmapped"}
    assert not un, f"Unmapped MMC label names: {sorted(un)}"


def _prices():
    snaps = sorted(SNAP.glob("*/prices.json"))
    p = json.loads(snaps[-1].read_text()) if snaps else None
    if not p or not any(s.get("status") in ("ok", "manual") for s in p["stores"].values()):
        pytest.skip("No supermarket prices yet: waiting for local/fetch_supermarkets.py")
    return p


def test_every_ingredient_has_a_price_somewhere(ing):
    p = _prices()
    priced = {iid for s in p["stores"].values() for iid in s.get("items", {})}
    missing = sorted(set(ing) - priced)
    assert not missing, f"No price at any store for: {missing}"


def test_all_prices_positive():
    p = _prices()
    bad = [(st, iid) for st, s in p["stores"].items() for iid, it in s.get("items", {}).items()
           if not ((it.get("preferred") or {}).get("regular_price") or 0) > 0]
    assert not bad


def test_per_kg_agrees_with_cup_string_within_2pct():
    mm = cup_mismatches(_prices())
    assert not mm, mm
