"""Dated snapshots of built data, plus diffs against the previous snapshot."""
from __future__ import annotations

import datetime as dt
import json
from pathlib import Path

from .fetch import DATA

SNAP = DATA / "snapshots"


def today() -> str:
    return dt.date.today().isoformat()


def write(name: str, obj, date: str | None = None) -> Path:
    d = SNAP / (date or today())
    d.mkdir(parents=True, exist_ok=True)
    p = d / f"{name}.json"
    p.write_text(json.dumps(obj, indent=1, ensure_ascii=False, sort_keys=True, default=str))
    return p


def previous(name: str, before: str | None = None) -> dict | list | None:
    before = before or today()
    dates = sorted(p.parent.name for p in SNAP.glob(f"*/{name}.json") if p.parent.name < before)
    if not dates:
        return None
    return json.loads((SNAP / dates[-1] / f"{name}.json").read_text())


def build_mmc_snapshot(listings: list[dict], pages: dict[str, dict], prov: dict, offers: list[dict]) -> dict:
    singles = []
    for l in listings:
        if l["has_sub_products"]:
            continue
        p = pages.get(l["sku"], {})
        singles.append({
            **l,
            "page": {k: p.get(k) for k in (
                "serving_size", "serving_size_g", "servings_per_package", "pack_size_g",
                "ingredients_html", "ingredients", "allergens", "panel_per_serve", "panel_per_100g",
                "instructions")},
            "price_per_serve": round(l["net_price"] / (p.get("servings_per_package") or 1), 2),
            "ingredient_status": "label" if p.get("ingredients") else "reconstructed",
            "source": prov["products"].get(l["sku"]),
        })
    bundles = [{**l, "source": prov["menu"]} for l in listings if l["has_sub_products"]]
    return {"fetched": prov["menu"]["fetched_at"], "singles": singles, "bundles": bundles, "offers": offers}


def diff_prices(cur: dict, prev: dict | None) -> list[dict]:
    if not prev:
        return []
    old = {p["sku"]: p for p in prev.get("singles", []) + prev.get("bundles", [])}
    changes = []
    for p in cur["singles"] + cur["bundles"]:
        o = old.pop(p["sku"], None)
        if o is None:
            changes.append({"sku": p["sku"], "name": p["name"], "change": "new", "now": p["net_price"]})
        elif o["net_price"] != p["net_price"]:
            changes.append({"sku": p["sku"], "name": p["name"], "change": "price",
                            "was": o["net_price"], "now": p["net_price"]})
    for sku, o in old.items():
        changes.append({"sku": sku, "name": o["name"], "change": "removed", "was": o["net_price"]})
    return changes
