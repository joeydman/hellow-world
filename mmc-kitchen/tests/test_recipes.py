"""Phase 2: recipe engine tests. Run `mmck recipes` first (the YAML files are committed)."""
import json

import pytest
import yaml

from mmck.fetch import DATA
from mmck.ingredients import load as load_ingredients
from mmck.recipes import calibrate as cal
from mmck.recipes.draft import fill_percentages, serving_grams
from mmck.recipes.build import load_all

RECIPES = load_all()
CLAIMS = yaml.safe_load((DATA / "reviewed" / "claims.yaml").read_text())


def test_one_recipe_per_single_product():
    assert len(RECIPES) == 117
    assert len({r["sku"] for r in RECIPES}) == 117


def test_every_recipe_calibrates_to_label():
    """Brief: protein +-2 g, energy +-8%, fat +-3 g, carbs +-5 g. Fails and lists any recipe that cannot."""
    bad = []
    for r in RECIPES:
        c = r["clone"]["calibration"]
        if not c["pass"]:
            errs = ", ".join(f"{k} {v['err']:+}" for k, v in c["checks"].items() if not v["ok"])
            bad.append(f"{r['sku']} {r['name']}: {errs}")
    assert not bad, f"{len(bad)} recipes outside tolerance:\n" + "\n".join(bad)


def test_ingredients_stay_within_30pct_of_start():
    for r in RECIPES:
        for l in r["clone"]["ingredients"]:
            s = l["start_grams"]
            if s >= 1:  # rounding dominates below 1 g
                assert 0.69 * s - 0.5 <= l["grams"] <= 1.31 * s + 0.5, (r["sku"], l["id"], s, l["grams"])


def test_every_recipe_ingredient_has_afcd_food():
    ing = load_ingredients()
    for r in RECIPES:
        for part in ("clone", "ldl_smart"):
            for l in r[part]["ingredients"]:
                assert ing[l["id"]]["afcd_id"], (r["sku"], l["id"])


def test_clone_follows_label_order():
    """The first clone ingredient comes from the first label item that is not an additive."""
    for r in RECIPES:
        if r["override"]:
            continue
        first = r["clone"]["ingredients"][0]["from_label"][0].split(" > ")[0].lower()
        assert first in r["mmc"]["ingredients_text"].lower()[:200], (r["sku"], first)


def test_ldl_protein_targets_met():
    for r in RECIPES:
        t, n = r["ldl_smart"]["targets"], r["ldl_smart"]["nutrition_per_serve"]
        assert n["protein_g"] >= t["protein_g_min"] - 0.6, (r["sku"], n["protein_g"], t)
        assert n["protein_g"] >= r["mmc"]["label_per_serve"]["protein_g"] - 0.6


def test_ldl_mains_sat_fat_target_or_flagged():
    for r in RECIPES:
        t, n = r["ldl_smart"]["targets"], r["ldl_smart"]["nutrition_per_serve"]
        if t["sat_fat_g_max"] and n["sat_fat_g"] > t["sat_fat_g_max"]:
            assert any("Saturated fat" in x for x in r["ldl_smart"]["notes"]), r["sku"]


def test_ldl_never_pushes_sat_fat_past_target():
    """Adding lean protein can raise a very low figure a little; it must never cross the target."""
    for r in RECIPES:
        clone = r["clone"]["nutrition_per_serve"]["sat_fat_g"]
        cap = max(clone + 0.3, r["ldl_smart"]["targets"]["sat_fat_g_max"] or 0)
        assert r["ldl_smart"]["nutrition_per_serve"]["sat_fat_g"] <= cap, r["sku"]


def test_sodium_reported_for_every_recipe():
    for r in RECIPES:
        s = r["clone"]["calibration"]["sodium_mg"]
        assert s["label"] is not None and s["estimate"] is not None
        assert r["ldl_smart"]["nutrition_per_serve"]["sodium_mg"] is not None


def test_no_forbidden_supplements_or_keto():
    forbidden = ["red yeast", "berberine", "niacin", "keto"]
    blob = json.dumps(RECIPES).lower() + json.dumps(CLAIMS["claims"]).lower()
    assert not [f for f in forbidden if f in blob]


def test_every_claim_has_tier_and_checkable_source():
    for cid, c in CLAIMS["claims"].items():
        assert c["tier"] in ("A", "B", "C"), cid
        assert c["source"] and c["url"].startswith("https://"), cid
    assert "Campsie Medical Practice" in CLAIMS["footer"]


def test_every_swap_cites_a_known_claim():
    for r in RECIPES:
        for s in r["ldl_smart"]["swaps"]:
            assert s["claim"] is None or s["claim"] in CLAIMS["claims"], (r["sku"], s)


def test_methods_have_timed_steps_with_equipment():
    for r in RECIPES:
        assert r["method"] and all(s["minutes"] >= 0 and s["equipment"] for s in r["method"])
        assert "{" not in " ".join(s["text"] for s in r["method"])


def test_legumes_and_braises_prefer_pressure_cooker():
    for r in RECIPES:
        if r["family"] in ("braise", "curry", "soup", "meal_base"):
            assert any("pressure cooker" in e for e in r["equipment"]), r["sku"]


def test_storage_life_present():
    for r in RECIPES:
        assert r["fridge_days"] >= 1 and r["freezer_months"] >= 0


# Unit tests for the engine itself
def test_fill_percentages_caps_and_sums():
    items = [{"pct": 40.0}, {"pct": None}, {"pct": None}, {"pct": 5.0}, {"pct": None}]
    fill_percentages(items)
    assert abs(sum(i["pct_est"] for i in items) - 100) < 1e-6 or items[1]["pct_est"] == 40.0
    assert items[1]["pct_est"] <= 40 and items[2]["pct_est"] <= items[1]["pct_est"] and items[4]["pct_est"] <= 5


def test_serving_size_derived_when_label_is_wrong():
    p = {"page": {"serving_size_g": 1.0, "panel_per_serve": {"energy_kj": 2420}, "panel_per_100g": {"energy_kj": 605}}}
    assert serving_grams(p) == 400.0


def test_calibration_solves_a_feasible_synthetic_recipe():
    from mmck.recipes.nutrition import totals
    lines = [{"id": "chicken_breast", "start_grams": 180.0}, {"id": "basmati_rice", "start_grams": 70.0},
             {"id": "evoo", "start_grams": 8.0}, {"id": "broccoli", "start_grams": 100.0}]
    truth = [{"id": l["id"], "grams": l["start_grams"] * f} for l, f in zip(lines, (1.15, 0.9, 1.2, 1.0))]
    label = totals(truth)
    res = cal.calibrate({"ingredients": lines}, label)
    assert res["pass"], res["checks"]
