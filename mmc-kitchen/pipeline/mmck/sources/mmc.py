"""My Muscle Chef: menu (RSC payload) and product pages.

The menu page is a Next.js app-router page. Its data arrives as
self.__next_f.push([1,"..."]) string chunks. Joined together they form lines of
the form "<hex id>:<payload>". JSON payloads are walked for product objects.
"""
from __future__ import annotations

import html
import json
import re
from typing import Any, Iterator

BASE = "https://www.mymusclechef.com"
MENU_URL = f"{BASE}/menu"
PRODUCT_KEYS = {"sku", "slug", "netPrice", "grossPrice", "hasSubProducts", "menuHierarchy", "nutritionalInfo"}
RECONSTRUCTED = {"BE031", "PBE002", "CH003"}  # no ingredient list on the MMC site (per v1)
EXPECTED_TWO_SERVE_HINT = ("protein pie", "protein meal base", "crunchy chicken bites", "PP002")

_PUSH_RE = re.compile(r'self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)')
_LINE_RE = re.compile(r"([0-9a-f]+):(.*)", re.S)


class ParseError(RuntimeError):
    pass


def rsc_text(page_html: str) -> str:
    chunks = _PUSH_RE.findall(page_html)
    if not chunks:
        raise ParseError("No self.__next_f.push([1, ...]) chunks found. Page shape changed?")
    return "".join(json.loads(f'"{c}"') for c in chunks)


def rsc_rows(page_html: str) -> dict[str, str]:
    """Split the joined RSC stream into rows by id.

    Normal rows run to the next newline. Text rows look like "<id>:T<hex byte length>,<text>"
    and may contain newlines, so they are read by length (UTF-8 bytes).
    """
    data = rsc_text(page_html).encode("utf-8")
    rows: dict[str, str] = {}
    pos, n = 0, len(data)
    while pos < n:
        colon = data.find(b":", pos)
        if colon < 0:
            break
        rid = data[pos:colon].decode().strip()
        if data[colon + 1:colon + 2] == b"T":
            comma = data.find(b",", colon)
            length = int(data[colon + 2:comma], 16)
            rows[rid] = data[comma + 1:comma + 1 + length].decode("utf-8")
            pos = comma + 1 + length
        else:
            nl = data.find(b"\n", colon)
            nl = n if nl < 0 else nl
            rows[rid] = data[colon + 1:nl].decode("utf-8")
            pos = nl + 1
    return rows


_REF_RE = re.compile(r"^\$([0-9a-f]+)$")


def resolve_refs(o: Any, rows: dict[str, str]) -> Any:
    """Replace "$<id>" strings that point at text rows with the row text."""
    if isinstance(o, dict):
        return {k: resolve_refs(v, rows) for k, v in o.items()}
    if isinstance(o, list):
        return [resolve_refs(v, rows) for v in o]
    if isinstance(o, str):
        m = _REF_RE.match(o)
        if m and m.group(1) in rows and rows[m.group(1)][:1] not in "[{":
            return rows[m.group(1)]
    return o


def rsc_json_lines(page_html: str) -> Iterator[tuple[str, Any]]:
    for rid, body in rsc_rows(page_html).items():
        if body[:1] not in "[{":
            continue
        try:
            yield rid, json.loads(body)
        except json.JSONDecodeError:
            continue  # non-JSON RSC rows (component refs) are expected


def _walk(o: Any, pred) -> Iterator[dict]:
    if isinstance(o, dict):
        if pred(o):
            yield o
        for v in o.values():
            yield from _walk(v, pred)
    elif isinstance(o, list):
        for v in o:
            yield from _walk(v, pred)


def parse_menu(page_html: str) -> list[dict]:
    """Return unique product listings (singles and bundles) keyed by first appearance of each sku."""
    seen: dict[str, dict] = {}
    for _, payload in rsc_json_lines(page_html):
        for o in _walk(payload, lambda d: PRODUCT_KEYS <= d.keys()):
            seen.setdefault(o["sku"], o)
    if not seen:
        raise ParseError("No product objects with the expected keys. MMC payload shape changed.")
    return [_listing(o) for o in seen.values()]


def _tag_texts(o: dict) -> list[str]:
    return [t.get("text", "") for t in o.get("productTags") or []]


def _listing(o: dict) -> dict:
    ni = o.get("nutritionalInfo") or {}
    cms = o.get("cms") or {}
    hier = [h.get("key") for h in o.get("menuHierarchy") or []]
    return {
        "sku": o["sku"],
        "slug": o["slug"],
        "name": o.get("name") or cms.get("displayName"),
        "category": o.get("category"),
        "display_category": (cms.get("defaultBreadcrumb") or [{}])[0].get("name"),
        "menu_hierarchy": hier,
        "net_price": o["netPrice"],
        "gross_price": o["grossPrice"],
        "promotion_total": o.get("promotionTotal", 0),
        "has_sub_products": bool(o["hasSubProducts"]),
        "is_bulk_discountable": o.get("isBulkDiscountable"),
        "status": o.get("status"),
        "visible": o.get("visible"),
        "tags": _tag_texts(o),
        "sub_products": [
            {"sku": s.get("sku"), "qty": s.get("qty", s.get("quantity"))}
            for s in o.get("subProducts") or [] if isinstance(s, dict)
        ],
        "listing_nutrition": {k: ni.get(k) for k in ("size", "unit", "calories", "protein", "fats", "carbs")},
        "protein_type": ni.get("proteinType"),
    }


PANEL_MAP = {
    "Energy": "energy_kj", "Calories": "energy_cal", "Protein": "protein_g", "Fat, Total": "fat_g",
    "Saturated": "sat_fat_g", "Carbohydrate": "carbs_g", "Sugars": "sugars_g",
    "Dietary Fibre": "fibre_g", "Sodium": "sodium_mg",
}


def _grab_object(s: str, start: int) -> dict:
    """Decode the JSON object that starts at s[start] (raw_decode tolerates trailing data)."""
    obj, _ = json.JSONDecoder().raw_decode(s, start)
    return obj


def parse_product_page(page_html: str) -> dict:
    rows = rsc_rows(page_html)
    p = None
    for body in rows.values():
        i = body.find('{"product":{"_id"')
        if i >= 0:
            p = _grab_object(body, i)["product"]
            break
    if p is None:
        raise ParseError('No {"product":{"_id"...}} object on product page')
    p = resolve_refs(p, rows)
    ni = p.get("nutritionalInfo") or {}
    per_serve: dict[str, float | None] = {}
    per_100: dict[str, float | None] = {}
    for row in ni.get("panelInfo") or []:
        for r in [row, *(row.get("children") or [])]:
            key = PANEL_MAP.get(r.get("name"))
            if key:
                per_serve[key] = r.get("perServing")
                per_100[key] = r.get("per100")
    ingredients_html = ni.get("ingredients") or ""
    return {
        "sku": p.get("sku"),
        "product_id": p.get("_id"),
        "name": p.get("name"),
        "pack_size_g": ni.get("size"),
        "serving_size": ni.get("servingSize"),
        "serving_size_g": _grams(ni.get("servingSize")),
        "servings_per_package": ni.get("servingsPerPackage"),
        "ingredients_html": ingredients_html,
        "ingredients": parse_ingredients(ingredients_html),
        "allergens": _strip(ni.get("allergens") or ""),
        "panel_per_serve": per_serve,
        "panel_per_100g": per_100,
        "instructions": [
            {"title": x.get("title"), "text": _strip(x.get("text") or "")}
            for x in ((p.get("cms") or {}).get("productInstruction") or {}).get("instructions") or []
        ],
    }


def _grams(v: Any) -> float | None:
    if v is None:
        return None
    m = re.search(r"([\d.]+)\s*g", str(v))
    return float(m.group(1)) if m else None


def _strip(h: str) -> str:
    h = re.sub(r"</p>\s*<p>|<br\s*/?>", "\n", h)
    return html.unescape(re.sub(r"<[^>]+>", "", h)).strip()


def split_top_level(text: str) -> list[str]:
    """Split on commas, newlines and sentence-ending full stops that are not inside brackets.

    Some labels run two paragraphs together ("...Citric Acid)).\nPeri Peri Sauce (33%) ...").
    """
    out, depth, cur = [], 0, []
    n = len(text)
    for idx, ch in enumerate(text):
        if ch in "([":
            depth += 1
        elif ch in ")]":
            depth = max(0, depth - 1)
        sentence_end = (ch == "." and depth == 0 and idx + 1 < n and text[idx + 1].isspace()
                        and not (idx > 0 and text[idx - 1].isdigit()))
        if depth == 0 and (ch == "," or ch == "\n" or sentence_end):
            out.append("".join(cur).strip())
            cur = []
        else:
            cur.append(ch)
    if "".join(cur).strip():
        out.append("".join(cur).strip())
    return out


_PCT_RE = re.compile(r"\(\s*(\d+(?:\.\d+)?)\s*%\s*\)|(\d+(?:\.\d+)?)\s*%")


def parse_ingredients(ingredients_html: str) -> list[dict]:
    """Top-level ingredients in label order with any stated percentage.

    "Australian Beef (34%)" -> {"name": "Australian Beef", "pct": 34.0}
    Sub-ingredients in brackets are kept as text in "detail".
    Component headings like "Chicken (55%) [..]" or "Rice: ..." are handled as plain items.
    """
    text = _strip(ingredients_html).strip().rstrip(".")
    items = []
    for raw in split_top_level(text):
        if not raw:
            continue
        pct = None
        m = re.match(r"^([^(\[]*?)\s*\(\s*(\d+(?:\.\d+)?)\s*%\s*\)", raw)
        if m:
            pct = float(m.group(2))
        else:
            m2 = re.match(r"^[^(\[]*?(\d+(?:\.\d+)?)\s*%", raw)
            if m2:
                pct = float(m2.group(1))
        name = re.split(r"\s*[(\[]", raw, maxsplit=1)[0]
        name = re.sub(r"\s*\d+(?:\.\d+)?\s*%", "", name).strip(" :")
        detail = raw[len(re.split(r"\s*[(\[]", raw, maxsplit=1)[0]):].strip()
        items.append({"name": name, "pct": pct, "detail": detail, "raw": raw})
    return items


def fetch_all(fetcher, only_singles: bool = True) -> tuple[list[dict], dict[str, dict], dict]:
    """Fetch the menu and every single-product page. Returns (listings, pages by sku, provenance)."""
    menu_resp = fetcher.get(MENU_URL)
    listings = parse_menu(menu_resp.text)
    pages: dict[str, dict] = {}
    prov = {"menu": {"url": MENU_URL, "fetched_at": menu_resp.fetched_at}, "products": {}}
    for item in listings:
        if only_singles and item["has_sub_products"]:
            continue
        url = f"{BASE}/products/{item['slug']}"
        resp = fetcher.get(url)
        try:
            pages[item["sku"]] = parse_product_page(resp.text)
        except ParseError as e:
            pages[item["sku"]] = {"sku": item["sku"], "error": str(e)}
        prov["products"][item["sku"]] = {"url": url, "fetched_at": resp.fetched_at}
    return listings, pages, prov
