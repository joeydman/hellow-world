"""Build a dated price snapshot from raw supermarket responses plus manual prices.

Raw responses are written by local/fetch_supermarkets.py (Joseph's own browser) under
data/raw/<store>/<date>/<request_key(store, term)>.json.gz.
"""
from __future__ import annotations

import csv
import datetime as dt
from pathlib import Path

from .fetch import DATA, RAW, Fetcher, latest_raw_dir, read_raw
from .ingredients import REVIEWED
from .ingredients import load as load_ingredients
from .sources.stores import PARSERS, STORES, choose
from .units import agrees, pack_grams, per_kg

MANUAL = REVIEWED / "manual_prices.csv"
SKU_FILE = REVIEWED / "ingredient_skus.csv"
STAPLES = ["chicken_breast", "beef_mince_5star", "eggs", "hp_yoghurt", "whey"]


def request_key(store: str, term: str) -> str:
    return Fetcher.key("SEARCH", f"{store}:{term.lower().strip()}", None)


def load_manual(path: Path = MANUAL) -> list[dict]:
    if not path.exists():
        return []
    rows = []
    with open(path, newline="") as fh:
        for r in csv.DictReader(fh):
            price = float(r["price"])
            g = float(r["pack_g"]) if r.get("pack_g") else pack_grams(r.get("pack_text"))
            rows.append({"ingredient_id": r["ingredient_id"], "store": r["store"], "sku": r.get("sku") or "manual",
                         "name": r.get("name") or r["ingredient_id"], "pack_text": r.get("pack_text"), "pack_g": g,
                         "price": price, "was_price": float(r["was_price"]) if r.get("was_price") else None,
                         "regular_price": float(r["was_price"]) if r.get("was_price") else price,
                         "on_special": bool(r.get("was_price")), "per_kg": per_kg(price, g),
                         "per_kg_source": "manual entry", "url": r.get("source") or "", "fetched_at": r["date"],
                         "confidence": "checked", "provenance": "manual"})
    return rows


def build(raw_root: Path = RAW) -> dict:
    ingredients = load_ingredients()
    by_store: dict[str, dict] = {}
    for store in STORES:
        d = latest_raw_dir(store, raw_root)
        if d is None:
            by_store[store] = {"status": "no_data", "items": {}}
            continue
        items, missing = {}, []
        for iid, ing in ingredients.items():
            term = ing["search"]
            p = d / f"{request_key(store, term)}.json.gz"
            if not p.exists():
                missing.append(iid)
                continue
            rec = read_raw(p)
            try:
                offers = PARSERS[store](rec["text"])
            except Exception as e:  # parsing problems are reported, never hidden
                items[iid] = {"error": f"parse failed: {e}"}
                continue
            best, cands = choose(term, offers)
            if best is None:
                missing.append(iid)
                continue
            best = {**best, "fetched_at": rec["fetched_at"], "source_url": rec["url"], "search": term,
                    "confidence": "checked" if best.get("match") == "name" else "derived",
                    "provenance": "search"}
            items[iid] = {"preferred": best, "candidates": cands[:5]}
        by_store[store] = {"status": "ok", "date": d.name, "items": items, "missing": missing}

    for m in load_manual():
        st = by_store.setdefault(m["store"], {"status": "manual", "items": {}})
        st["items"][m["ingredient_id"]] = {"preferred": m, "candidates": [m]}

    return {"built": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "stores": by_store}


def cup_mismatches(snapshot: dict) -> list[dict]:
    """Per-kg from price and pack size versus the store's own cup string (both on the same price basis)."""
    out = []
    for store, s in snapshot["stores"].items():
        for iid, it in s.get("items", {}).items():
            o = it.get("preferred") or {}
            if o.get("cup_per_kg") and o.get("pack_g") and o.get("cup_basis_price"):
                mine = per_kg(o["cup_basis_price"], o["pack_g"])
                if not agrees(mine, o["cup_per_kg"]):
                    out.append({"store": store, "ingredient_id": iid, "name": o["name"], "pack_text": o["pack_text"],
                                "computed": mine, "cup": o["cup_per_kg"]})
    return out


def write_sku_file(snapshot: dict, path: Path = SKU_FILE) -> None:
    """ingredient -> store SKUs, keeping any row Joseph marked reviewed=yes."""
    kept = {}
    if path.exists():
        with open(path, newline="") as fh:
            for r in csv.DictReader(fh):
                if r.get("reviewed") == "yes":
                    kept[(r["ingredient_id"], r["store"])] = r
    fields = ["ingredient_id", "store", "sku", "name", "pack_text", "pack_g", "regular_price", "per_kg",
              "preferred", "reviewed", "url"]
    with open(path, "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=fields)
        w.writeheader()
        for store, s in snapshot["stores"].items():
            for iid, it in sorted(s.get("items", {}).items()):
                if (iid, store) in kept:
                    w.writerow(kept[(iid, store)])
                    continue
                pref = (it.get("preferred") or {}).get("sku")
                for c in it.get("candidates", []):
                    w.writerow({"ingredient_id": iid, "store": store, "sku": c["sku"], "name": c["name"],
                                "pack_text": c.get("pack_text"), "pack_g": c.get("pack_g"),
                                "regular_price": c.get("regular_price"), "per_kg": c.get("per_kg"),
                                "preferred": "yes" if c["sku"] == pref else "", "reviewed": "",
                                "url": c.get("url")})
