"""Supermarket response parsers and SKU selection.

Each parser turns one raw search response into a list of offers:
  {store, sku, name, pack_text, pack_g, price, was_price, regular_price, on_special,
   per_kg, per_kg_source, cup_string, url}
regular_price is what long-run costing uses (the was price when on special).
"""
from __future__ import annotations

import json
import re
from typing import Any, Iterator

from ..units import pack_grams, parse_cup, per_kg

STORES = ["woolworths", "coles", "aldi", "harrisfarm"]  # display order

WOOLWORTHS_SEARCH = "https://www.woolworths.com.au/apis/ui/Search/products"


def woolworths_body(term: str, page_size: int = 24) -> dict:
    return {"SearchTerm": term, "PageSize": page_size, "PageNumber": 1, "SortType": "TraderRelevance",
            "Location": f"/shop/search/products?searchTerm={term}", "Filters": [], "IsSpecial": False,
            "ExcludeSearchTypes": ["UntraceableVendors"], "GpBoost": 0, "GroupEdmVariants": True}


def _offer(store, sku, name, pack_text, price, was, cup, url, unit_per_kg=None):
    if price is None:
        return None
    price = float(price)
    was = float(was) if was not in (None, "", 0) else None
    on_special = bool(was and was > price)
    regular = was if on_special else price
    g = pack_grams(pack_text) or pack_grams(name)
    pk_cup = parse_cup(cup)
    pk_pack = per_kg(regular, g)
    if unit_per_kg is not None:
        pk, src = float(unit_per_kg), "store per-kg price"
    elif pk_pack is not None:
        pk, src = pk_pack, "price / pack size"
    else:
        pk, src = pk_cup, "cup string"
    return {"store": store, "sku": str(sku), "name": name, "pack_text": pack_text, "pack_g": g,
            "price": price, "was_price": was, "regular_price": regular, "on_special": on_special,
            "per_kg": pk, "per_kg_source": src, "cup_string": cup, "cup_per_kg": pk_cup, "url": url}


def parse_woolworths(text: str) -> list[dict]:
    data = json.loads(text)
    out = []
    for group in data.get("Products") or []:
        for p in group.get("Products") or []:
            if not p.get("IsAvailable", True):
                continue
            o = _offer("woolworths", p.get("Stockcode"), p.get("DisplayName") or p.get("Name"),
                       p.get("PackageSize"), p.get("Price"), p.get("WasPrice"), p.get("CupString"),
                       f"https://www.woolworths.com.au/shop/productdetails/{p.get('Stockcode')}/{p.get('UrlFriendlyName', '')}")
            if o:
                # Cup price is quoted on the current (possibly special) price. Compare like with like.
                o["cup_basis_price"] = float(p["Price"]) if p.get("Price") is not None else None
                out.append(o)
    return out


def parse_coles(text: str) -> list[dict]:
    data = json.loads(text)
    results = (((data.get("pageProps") or {}).get("searchResults") or {}).get("results")) or []
    out = []
    for r in results:
        if r.get("_type") != "PRODUCT" or not r.get("pricing"):
            continue
        pr = r["pricing"]
        name = " ".join(x for x in [r.get("brand"), r.get("name")] if x)
        slug = re.sub(r"[^a-z0-9]+", "-", f"{name} {r.get('size', '')}".lower()).strip("-")
        o = _offer("coles", r.get("id"), name, r.get("size"), pr.get("now"), pr.get("was"),
                   pr.get("comparable"), f"https://www.coles.com.au/product/{slug}-{r.get('id')}")
        if o:
            o["cup_basis_price"] = float(pr["now"]) if pr.get("now") is not None else None
            out.append(o)
    return out


def parse_harrisfarm(text: str) -> list[dict]:
    """Shopify predictive search: /search/suggest.json?q=...&resources[type]=product"""
    data = json.loads(text)
    prods = (((data.get("resources") or {}).get("results") or {}).get("products")) or []
    out = []
    for p in prods:
        if p.get("available") is False:
            continue
        price = _money(p.get("price"))
        was = _money(p.get("compare_at_price_max"))
        title = p.get("title") or ""
        pack = title.split("|")[-1].strip() if "|" in title else title
        unit_per_kg = price if re.search(r"\bper\s*kg\b|\b/\s*kg\b|\bkg\b$", pack, re.I) and not pack_grams(pack) else None
        o = _offer("harrisfarm", p.get("id") or p.get("handle"), title, pack, price, was, None,
                   "https://www.harrisfarm.com.au" + (p.get("url") or f"/products/{p.get('handle')}").split("?")[0],
                   unit_per_kg=unit_per_kg)
        if o:
            out.append(o)
    return out


def _money(v: Any) -> float | None:
    if v in (None, ""):
        return None
    s = str(v).replace("$", "").replace(",", "")
    try:
        f = float(s)
    except ValueError:
        return None
    return f / 100 if "." not in s and f > 500 else f  # Shopify sometimes returns cents


def _walk(o: Any) -> Iterator[dict]:
    if isinstance(o, dict):
        yield o
        for v in o.values():
            yield from _walk(v)
    elif isinstance(o, list):
        for v in o:
            yield from _walk(v)


def parse_aldi(text: str) -> list[dict]:
    """Best effort. ALDI's product search JSON shape is checked on the first local run.

    Looks for objects that carry a name, an SKU-like id and a price amount.
    """
    data = json.loads(text)
    out, seen = [], set()
    for d in _walk(data):
        name = d.get("name") or d.get("title")
        sku = d.get("sku") or d.get("id") or d.get("productId")
        price = d.get("price")
        amount = None
        if isinstance(price, dict):
            amount = price.get("amountRelevantDisplay") or price.get("amount") or price.get("value")
            if isinstance(amount, str):
                amount = _money(amount)
            elif isinstance(amount, (int, float)) and price.get("amount") == amount and amount > 100:
                amount = amount / 100  # ALDI API amounts are in cents
            cup = price.get("comparisonDisplay") or price.get("comparison")
            was = price.get("wasPriceDisplay")
        else:
            amount, cup, was = _money(price), None, None
        if not (name and sku and amount) or sku in seen:
            continue
        seen.add(sku)
        o = _offer("aldi", sku, name, d.get("sellingSize") or d.get("size"), amount, _money(was),
                   cup if isinstance(cup, str) else None,
                   f"https://www.aldi.com.au/product/{d.get('urlSlugText', sku)}")
        if o:
            out.append(o)
    return out


PARSERS = {"woolworths": parse_woolworths, "coles": parse_coles, "harrisfarm": parse_harrisfarm, "aldi": parse_aldi}

_STOP = {"x", "pack", "can", "g", "kg", "l", "ml", "the", "and", "of", "in", "with"}


def tokens(s: str) -> set[str]:
    return {t for t in re.findall(r"[a-z]+", s.lower()) if t not in _STOP and len(t) > 1}


def choose(term: str, offers: list[dict], top_n: int = 8) -> tuple[dict | None, list[dict]]:
    """Pick a preferred SKU: among the first top_n results whose name contains every word of the
    search term (sizes ignored), take the lowest regular per-kg price. Returns (choice, candidates)."""
    want = tokens(re.sub(r"\d+\s*(g|kg|ml|l|pack)\b", "", term.lower()))
    cands = [o for o in offers[:top_n] if want <= tokens(o["name"]) and o.get("per_kg")]
    if not cands:
        cands = [o for o in offers[:3] if o.get("per_kg")]
        if not cands:
            return None, []
        for c in cands:
            c["match"] = "weak"
    else:
        for c in cands:
            c["match"] = "name"
    best = min(cands, key=lambda o: o["per_kg"])
    return best, cands
