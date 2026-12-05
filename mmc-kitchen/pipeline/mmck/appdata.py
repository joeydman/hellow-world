"""Write data/build/app-data.json: everything the app bundles, in a compact form.

Every number keeps its source and date. Confidence tags used by the app:
  checked  read directly from a source on the date given (MMC label, MMC price, offer text)
  derived  calculated from checked data (calibrated recipe, AFCD-based nutrition of the LDL-smart version)
  estimate a modelled figure with known error (sodium of home versions, cooked yields)
"""
from __future__ import annotations

import csv
import json
import re

import yaml

from .fetch import DATA
from .recipes.build import load_all, latest_mmc
from .recipes.ldl import MAIN_CATEGORIES

BUILD = DATA / "build"
OUT = BUILD / "app-data.json"
CLAIMS = DATA / "reviewed" / "claims.yaml"
INGREDIENTS = DATA / "reviewed" / "ingredients.csv"

DASHES = re.compile("[‒–—―]")


def clean(o):
    """App text rules: no em or en dashes anywhere in the bundle."""
    if isinstance(o, str):
        return DASHES.sub(" to ", o) if re.search(r"\d\s*[–]\s*\d", o) else DASHES.sub(", ", o)
    if isinstance(o, dict):
        return {k: clean(v) for k, v in o.items()}
    if isinstance(o, list):
        return [clean(v) for v in o]
    return o


def _lines(rows):
    return [[r["id"], r["grams"]] for r in rows]


def _nut(n):
    keys = ["energy_kj", "protein_g", "fat_g", "sat_fat_g", "carbs_g", "sugars_g", "fibre_g", "sodium_mg"]
    return {k: round(float(n[k]), 1) if n.get(k) is not None else None for k in keys}


def full_nutrients(lines, ings: dict, afcd: dict) -> list:
    """All tracker nutrients (foods.KEYS order) for a recipe version, from AFCD per-100 g values."""
    from .sources.foods import KEYS
    tot = [0.0] * len(KEYS)
    seen = [False] * len(KEYS)
    for l in lines:
        row = afcd.get(ings.get(l["id"], {}).get("afcd", ""))
        if not row:
            continue
        for i, v in enumerate(row):
            if v is not None:
                tot[i] += v * l["grams"] / 100
                seen[i] = True
    return [round(t, 3 if KEYS[i] == "tf" else 1) if seen[i] else None for i, t in enumerate(tot)]


def product(r: dict, ings: dict | None = None, afcd: dict | None = None) -> dict:
    m = r["mmc"]
    cal = r["clone"]["calibration"]
    main = r["category"] in MAIN_CATEGORIES or r["sku"] == "BK018"
    return {
        "sku": r["sku"], "name": r["name"], "family": r["family"], "category": r["category"], "main": main,
        "serving_g": r["serving_g"],
        "mmc": {"price": m["price_pack"], "serves": m["servings_per_pack"], "price_serve": m["price_per_serve"],
                "label": _nut(m["label_per_serve"]), "url": m["url"], "checked": m["checked"],
                "bulk": bool(m["bulk_discount_eligible"]), "ingredients_text": m["ingredients_text"]},
        "clone": {"ing": _lines(r["clone"]["ingredients"]), "nut": _nut(r["clone"]["nutrition_per_serve"]),
                  "pass": cal["pass"], "scale": cal["ingoing_scale"],
                  "checks": {k: [v["target"], v["got"], v["limit"], v["ok"]] for k, v in cal["checks"].items()}},
        "smart": {"ing": _lines(r["ldl_smart"]["ingredients"]), "nut": _nut(r["ldl_smart"]["nutrition_per_serve"]),
                  "swaps": [{"from": s.get("from"), "to": s.get("to") or [], "g": s.get("grams"),
                             "rule": s["rule"], "claim": s.get("claim")} for s in r["ldl_smart"]["swaps"]],
                  "targets": r["ldl_smart"]["targets"], "notes": r["ldl_smart"]["notes"],
                  "how": r["ldl_smart"]["method_changes"] or []},
        "full": ({"clone": full_nutrients(r["clone"]["ingredients"], ings, afcd),
                  "smart": full_nutrients(r["ldl_smart"]["ingredients"], ings, afcd)} if afcd else None),
        "override": r.get("override"),
        "equipment": r["equipment"], "prep_min": r["prep_min"], "cook_min": r["cook_min"],
        "fridge_days": r["fridge_days"], "freezer_months": r["freezer_months"], "freeze_note": r["freeze_note"],
        "method": [{"t": s["text"], "eq": s["equipment"], "min": s["minutes"], "p": bool(s["passive"])}
                   for s in r["method"]],
    }


def ingredients() -> dict:
    out = {}
    with INGREDIENTS.open() as fh:
        for row in csv.DictReader(fh):
            out[row["id"]] = {"name": row["name"], "aisle": row["aisle"] or "Other", "state": row["state"],
                              "yield": float(row["cooked_yield"]) if row["cooked_yield"] else None,
                              "yield_source": row["yield_source"], "afcd": row["afcd_id"], "match": row["match"]}
    return out


def build() -> dict:
    snap_date, mmc = latest_mmc()
    claims = yaml.safe_load(CLAIMS.read_text())
    recipes = load_all()
    from .sources.foods import afcd_table
    afcd = afcd_table()
    ings = ingredients()
    data = {
        "meta": {"built": snap_date, "mmc_checked": snap_date, "afcd": "AFCD Release 3, FSANZ, Dec 2025",
                 "footer": claims["footer"], "excluded": claims["excluded"],
                 "prices": "Supermarket prices not loaded yet. Home cost is shown once the local price run is in.",
                 "targets": {"protein_day_g": 150, "meals_week": 14, "weight_kg": 83}},
        "claims": claims["claims"],
        "offers": [{k: o.get(k) for k in ("id", "label", "pct", "applies", "min_order", "status", "checked",
                                            "source_url", "note", "default_on")} for o in mmc["offers"]],
        "bundles": [{"sku": b["sku"], "name": b["name"], "price": b["net_price"],
                     "items": [[s.get("sku"), s.get("qty")] for s in (b.get("sub_products") or [])]}
                    for b in mmc["bundles"]],
        "ingredients": ings,
        "products": [product(r, ings, afcd) for r in recipes],
    }
    data = clean(data)
    BUILD.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, separators=(",", ":"), default=str))
    return data
