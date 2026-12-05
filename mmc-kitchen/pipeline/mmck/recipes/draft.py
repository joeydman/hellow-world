"""Draft a home recipe from an MMC label.

1. Walk the label in order. Mapped names become canonical ingredients. Additives are dropped
   (their mass still counts when spreading unstated percentages). Composites ("Vegetables (32%)
   (Crushed Tomatoes (19%), Onion, ...)") are expanded into their mapped parts.
2. Fill unstated percentages. Labels list ingredients in descending ingoing weight, so each
   unstated item is capped by the stated percentage before it and decays geometrically.
3. Convert to grams per serve. Meat percentages are taken as raw ingoing weight. Rice, pasta,
   grains and dried legumes on MMC labels are cooked components, so they are divided by the
   cooked-yield factor to give dry weight.
"""
from __future__ import annotations

import re

from ..ingredients import alias_index, classify, load, load_ignore, norm
from ..sources.mmc import split_top_level

DECAY = 0.85
COOKED_ON_LABEL = {"basmati_rice", "brown_rice", "arborio_rice", "pasta_white", "pasta_wholemeal", "quinoa", "red_lentils"}

# Composites whose parts do not map: modelled as the closest canonical ingredient.
COMPOSITE_FALLBACK = {
    "protein blend": "whey", "soy crisp": "whey", "cake mix": "flour_sr", "marshmallow": "sugar",
    "cookie pieces": "flour_plain", "vanilla biscuit crumb": "flour_plain", "caramel fudge": "brown_sugar",
    "caramel fudge pieces": "brown_sugar", "caramel centre": "brown_sugar", "choc hazelnut centre": "dark_choc",
    "strawberry centre": "sugar", "hot & spicy crumbed chicken": "chicken_breast", "crumbed chicken": "chicken_breast",
    "miso sesame dressing": "sesame_oil", "nam jim sauce": "fish_sauce", "lemongrass": "ginger", "tabasco": "chilli",
    "vegetables": "onion",
}


def _inner(detail: str) -> list[str]:
    d = detail.strip()
    d = re.sub(r"^\(\s*\d+(?:\.\d+)?\s*%\s*\)\s*", "", d)
    if d[:1] in "([" and d[-1:] in ")]":
        d = d[1:-1]
    return split_top_level(d) if d else []


def _parse_item(raw: str) -> tuple[str, float | None, str]:
    m = re.match(r"^([^(\[]*?)\s*\(\s*(\d+(?:\.\d+)?)\s*%\s*\)", raw)
    pct = float(m.group(2)) if m else None
    if pct is None:
        m2 = re.match(r"^[^(\[]*?(\d+(?:\.\d+)?)\s*%", raw)
        pct = float(m2.group(1)) if m2 else None
    head = re.split(r"\s*[(\[]", raw, maxsplit=1)[0]
    name = re.sub(r"\s*\d+(?:\.\d+)?\s*%", "", head).strip(" :")
    return name, pct, raw[len(head):].strip()


def fill_percentages(items: list[dict]) -> list[dict]:
    """items: [{pct or None}] in label order (all items, including additives). Sets 'pct_est'."""
    known = sum(i["pct"] for i in items if i["pct"])
    unknown = [i for i in items if not i["pct"]]
    remaining = max(0.0, 100.0 - known)
    cap = 100.0
    raw_w = []
    k = 0
    for i in items:
        if i["pct"]:
            cap = i["pct"]
            k = 0
            continue
        k += 1
        raw_w.append((i, cap * DECAY ** k, cap))
    total = sum(w for _, w, _ in raw_w)
    scale = remaining / total if total else 0
    for i, w, c in raw_w:
        i["pct_est"] = min(w * scale, c)
    for i in items:
        if i["pct"]:
            i["pct_est"] = i["pct"]
    return items


# Mapped label items that are really compound sauces or pre-marinated meat: expand into parts.
EXPAND_LABELS = {
    "chipotle sauce", "garlic sauce", "chimichurri mayo", "burger sauce", "toasted muesli", "satay sauce",
    "smokey bbq marinade", "bbq spice glaze", "herb & garlic butter", "chipotle butter", "marinated chicken breast",
    "marinated beef", "basil pesto", "flat bread",
}
MAX_DEPTH = 4
SUB_DECAY = 0.6
ALLERGENS = {"milk", "wheat", "soy", "soybean", "egg", "gluten", "sesame", "fish", "crustacea", "peanut",
             "tree nuts", "lupin", "sulphites", "almond", "cashew", "walnut", "barley", "oats"}


def allergen_only(detail: str) -> bool:
    """'(Milk)' or '(Wheat, Soy)' declares allergens, not ingredients."""
    parts = [_parse_item(s)[0].lower().strip("* ") for s in _inner(detail)]
    return bool(parts) and all(p in ALLERGENS for p in parts)


def _expand(label: str, pct: float, detail: str, idx, ignore, add, depth: int) -> bool:
    """Spread pct over the mapped parts of a compound item. Returns False if nothing mapped."""
    if depth > MAX_DEPTH or not detail or allergen_only(detail):
        return False
    subs = []
    for s in _inner(detail):
        n, p, d = _parse_item(s)
        if not n:
            continue
        kind, iid = classify(n, idx, ignore)
        subs.append({"label": n, "pct": p, "kind": kind, "iid": iid, "detail": d, "stated": bool(p)})
    if not subs:
        return False
    # Sub-percentages are of the whole product ("Vegetables (32%) (Tomatoes (19%) ...)") unless they
    # cannot be ("Marinated Chicken (67%) (Chicken (94%) ...)"), in which case they are of the parent.
    stated_subs = [x["pct"] for x in subs if x["pct"]]
    relative = bool(stated_subs) and (max(stated_subs) > pct or sum(stated_subs) > pct + 0.5)
    for x in subs:
        if x["pct"] and relative:
            x["pct"] = x["pct"] / 100 * pct
    stated = sum(x["pct"] for x in subs if x["pct"])
    rest = max(0.0, pct - stated)
    unstated = [x for x in subs if not x["pct"]]
    weights = [SUB_DECAY ** (k + 1) for k in range(len(unstated))]
    tw = sum(weights) or 1
    for x, w in zip(unstated, weights):
        x["pct"] = rest * w / tw
    any_mapped = False
    for x in subs:
        path = f"{label} > {x['label']}"
        if x["kind"] == "ignore":
            continue
        if x["kind"] == "mapped" and not (norm(x["label"]) in EXPAND_LABELS and x["detail"]):
            add(x["iid"], x["pct"], path, x["stated"])
            any_mapped = True
        elif _expand(path, x["pct"], x["detail"], idx, ignore, add, depth + 1):
            any_mapped = True
        elif x["kind"] == "mapped":
            add(x["iid"], x["pct"], path, x["stated"])
            any_mapped = True
        elif norm(x["label"]) in COMPOSITE_FALLBACK:
            add(COMPOSITE_FALLBACK[norm(x["label"])], x["pct"], path, False)
            any_mapped = True
    return any_mapped


def _dry_basis(iid: str, pct: float) -> bool:
    """MMC lists rice or pasta either as the cooked component (25 to 45%) or, when cooking water is
    listed separately, as dry ingoing weight (usually under 15%)."""
    return pct < 15


def draft(product: dict, ingredients: dict | None = None, overrides: dict | None = None) -> dict:
    ingredients = ingredients or load()
    idx, ignore = alias_index(ingredients), load_ignore()
    page = product["page"]
    serve_g = serving_grams(product)
    ov = (overrides or {}).get(product["sku"])

    lines: dict[str, dict] = {}

    def add(iid: str, pct: float, label: str, stated: bool):
        row = lines.setdefault(iid, {"id": iid, "pct": 0.0, "labels": [], "stated": False, "dry": False})
        row["pct"] += pct
        row["labels"].append(label)
        row["stated"] = row["stated"] or stated

    if ov and ov.get("ingredients"):
        for iid, g in ov["ingredients"].items():
            add(iid, g / serve_g * 100, f"override: {ov['reason']}", False)
            lines[iid]["dry"] = True  # override grams are already raw or dry
    else:
        flat = []
        for it in page["ingredients"]:
            kind, iid = classify(it["name"], idx, ignore)
            flat.append({"label": it["name"], "pct": it["pct"], "kind": kind, "iid": iid, "detail": it["detail"]})
        fill_percentages(flat)
        for f in flat:
            if f["kind"] == "ignore":
                continue
            if f["kind"] == "mapped" and not (norm(f["label"]) in EXPAND_LABELS and f["detail"] and not allergen_only(f["detail"])):
                add(f["iid"], f["pct_est"], f["label"], bool(f["pct"]))
                if f["iid"] in COOKED_ON_LABEL and _dry_basis(f["iid"], f["pct_est"]):
                    lines[f["iid"]]["dry"] = True
            elif not _expand(f["label"], f["pct_est"], f["detail"], idx, ignore, add, 1):
                fb = f["iid"] if f["kind"] == "mapped" else COMPOSITE_FALLBACK.get(norm(f["label"]))
                if fb:
                    add(fb, f["pct_est"], f["label"], bool(f["pct"]))

    out = []
    for iid, row in lines.items():
        ing = ingredients[iid]
        g_label = row["pct"] / 100 * serve_g
        y = ing["cooked_yield"]
        if iid in COOKED_ON_LABEL and y and not row["dry"]:
            g, basis = g_label / y, f"label {row['pct']:.1f}% of serve as cooked, / yield {y}"
        else:
            g, basis = g_label, f"label {row['pct']:.1f}% of serve" + (" (dry ingoing)" if iid in COOKED_ON_LABEL else "")
        out.append({"id": iid, "grams": g, "start_grams": g, "pct": round(row["pct"], 2),
                    "pct_stated": row["stated"], "labels": row["labels"], "basis": basis})
    return {"sku": product["sku"], "serving_g": serve_g, "ingredients": out,
            "override": ov.get("reason") if ov else None}


def serving_grams(product: dict) -> float:
    """Serve weight. Uses the panel's per-serve / per-100 g energy ratio when the stated size is
    missing or inconsistent (e.g. CH087 lists 1 g; shakes list none)."""
    page = product["page"]
    stated = page.get("serving_size_g")
    ps, p100 = page["panel_per_serve"], page["panel_per_100g"]
    derived = None
    if ps.get("energy_kj") and p100.get("energy_kj"):
        derived = round(ps["energy_kj"] / p100["energy_kj"] * 100, 1)
    if stated and derived and abs(stated - derived) / derived < 0.1:
        return stated
    return derived or stated or 0.0
