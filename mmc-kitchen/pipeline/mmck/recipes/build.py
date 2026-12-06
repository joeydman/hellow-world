"""Build data/recipes/<SKU>.yaml for every MMC single product."""
from __future__ import annotations

import json
import re
from pathlib import Path

import yaml

from ..fetch import DATA
from ..ingredients import load as load_ingredients
from ..snapshot import SNAP
from . import ldl
from .calibrate import calibrate
from .draft import draft
from .families import F, family_for, method

RECIPES = DATA / "recipes"
OVERRIDES = DATA / "reviewed" / "recipe_overrides.yaml"


def latest_mmc() -> tuple[str, dict]:
    p = sorted(SNAP.glob("*/mmc.json"))[-1]
    return p.parent.name, json.loads(p.read_text())


def load_overrides() -> dict:
    return (yaml.safe_load(OVERRIDES.read_text()) or {}).get("overrides", {}) if OVERRIDES.exists() else {}


def build_one(product: dict, ingredients: dict, overrides: dict, snap_date: str) -> dict:
    label = product["page"]["panel_per_serve"]
    d = draft(product, ingredients, overrides)
    if re.search(r"\bSteak\b", product["name"]):  # a steak dish is a steak cut, not diced beef
        for l in d["ingredients"]:
            if l["id"] == "beef_diced_lean":
                l["id"] = "beef_rump"
    cal = calibrate(d, label)
    fam = family_for(product["sku"], product["name"])
    tmpl = F[fam]
    ov = overrides.get(product["sku"], {})
    smart = ldl.make(product, fam, cal["ingredients"], label, ov.get("ldl"))
    if fam == "shake":
        # MMC shakes are mostly water (first ingredient on the label). The label-derived recipe lists only
        # milk, whey and flavour, which makes about half a shake. Water makes up the MMC serve weight.
        for lines in (cal["ingredients"], smart["ingredients"]):
            gap = d["serving_g"] - sum(l["grams"] for l in lines if l["id"] != "water")
            if gap >= 20:
                lines.append({"id": "water", "grams": float(round(gap / 10) * 10), "pct": None, "pct_stated": False,
                              "labels": ["water (made up to the serve weight)"], "start_grams": float(round(gap / 10) * 10)})

    def lines_out(lines, with_label=False):
        out = []
        for l in lines:
            l.setdefault("pct", None); l.setdefault("pct_stated", False); l.setdefault("labels", []); l.setdefault("start_grams", l["grams"])
            ing = ingredients[l["id"]]
            row = {"id": l["id"], "name": ing["name"], "grams": l["grams"], "state": ing["state"]}
            if ing["cooked_yield"]:
                row["cooked_grams"] = round(l["grams"] * ing["cooked_yield"])
            if with_label:
                row["label_pct"] = l["pct"]
                row["pct_stated_on_label"] = l["pct_stated"]
                row["from_label"] = l["labels"][:4]
                row["start_grams"] = round(l["start_grams"], 1)  # already scaled by the ingoing factor
            out.append(row)
        return out

    serves = product["page"]["servings_per_package"] or 1
    raw_ing = " ".join(i["raw"] for i in product["page"]["ingredients"]).lower()
    clone_notes = []
    if re.search(r"glycer", raw_ing):
        clone_notes.append("MMC uses glycerine to keep this soft and moist. There is no home equivalent, so it is left out; "
                           "expect a slightly firmer, drier texture. Eat within the fridge life. The calibration absorbs its energy.")
    return {
        "sku": product["sku"],
        "name": product["name"].strip(),
        "family": fam,
        "category": product["category"],
        "serving_g": d["serving_g"],
        "mmc": {
            "price_pack": product["net_price"],
            "servings_per_pack": serves,
            "price_per_serve": round(product["net_price"] / serves, 2),
            "label_per_serve": label,
            "ingredients_text": " ".join(i["raw"] for i in product["page"]["ingredients"])[:2000],
            "url": (product.get("source") or {}).get("url"),
            "checked": snap_date,
            "bulk_discount_eligible": product.get("is_bulk_discountable"),
        },
        "override": d["override"],
        "clone": {
            "ingredients": lines_out(cal["ingredients"], with_label=True),
            "nutrition_per_serve": cal["result"],
            "notes": clone_notes,
            "calibration": {
                "pass": cal["pass"], "ingoing_scale": cal["scale"],
                "checks": cal["checks"],
                "sodium_mg": {"label": label.get("sodium_mg"), "estimate": cal["result"]["sodium_mg"]},
                "method": "scipy lsq_linear (bvls), each ingredient within +-15% (label-stated percentages, where the macros allow) or +-30% of its scaled label-derived start",
                "stated_bound": cal["stated_bound"],
            },
        },
        "ldl_smart": {
            "ingredients": lines_out(smart["ingredients"]),
            "nutrition_per_serve": smart["totals"],
            "swaps": smart["swaps"],
            "targets": smart["targets"],
            "notes": smart["notes"] + clone_notes,
            "method_changes": smart["method_changes"],
        },
        "ldl_overrides": ov.get("ldl") or {},
        "equipment": tmpl["equipment"],
        "prep_min": tmpl["prep_min"],
        "cook_min": tmpl["cook_min"],
        "fridge_days": tmpl["fridge_days"],
        "freezer_months": tmpl["freezer_months"],
        "freeze_note": tmpl["freeze_note"],
        "method": method(fam, cal["ingredients"], ingredients),
        "ldl_method_note": ("Same method with the LDL-smart ingredient list, plus the changes listed." if smart["swaps"] else ""),
    }


def plain(o):
    """numpy scalars to plain Python, recursively, so YAML stays readable."""
    if isinstance(o, dict):
        return {k: plain(v) for k, v in o.items()}
    if isinstance(o, list):
        return [plain(v) for v in o]
    if hasattr(o, "item") and not isinstance(o, (str, bytes)):
        o = o.item()
    if isinstance(o, float):
        return round(o, 2)
    return o


def build_all(out_dir: Path = RECIPES) -> list[dict]:
    snap_date, mmc = latest_mmc()
    ingredients = load_ingredients()
    overrides = load_overrides()
    out_dir.mkdir(parents=True, exist_ok=True)
    recipes = []
    for p in mmc["singles"]:
        r = plain(build_one(p, ingredients, overrides, snap_date))
        (out_dir / f"{r['sku']}.yaml").write_text(yaml.safe_dump(r, sort_keys=False, allow_unicode=True, width=110))
        recipes.append(r)
    return recipes


def load_all(out_dir: Path = RECIPES) -> list[dict]:
    return [yaml.safe_load(p.read_text()) for p in sorted(out_dir.glob("*.yaml"))]
