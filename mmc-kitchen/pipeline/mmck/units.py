"""Pack sizes, cup strings and price per kg (or per litre, treated as per kg for costing)."""
from __future__ import annotations

import re

_MASS = {"g": 1.0, "gm": 1.0, "kg": 1000.0, "mg": 0.001, "ml": 1.0, "l": 1000.0, "lt": 1000.0, "ltr": 1000.0}


def pack_grams(text: str | None) -> float | None:
    """'500g' -> 500, '1kg' -> 1000, '2L' -> 2000, '4 x 125g' -> 500, '12 pack' -> None."""
    if not text:
        return None
    t = text.lower().replace(",", "")
    m = re.search(r"(\d+)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(kg|g|ml|l)\b", t)
    if m:
        return int(m.group(1)) * float(m.group(2)) * _MASS[m.group(3)]
    m = re.search(r"(\d+(?:\.\d+)?)\s*(kg|gm|g|ml|ltr|lt|l)\b", t)
    if m:
        return float(m.group(1)) * _MASS[m.group(2)]
    return None


def parse_cup(cup: str | None) -> float | None:
    """Woolworths/Coles cup string -> $ per kg (or per L). '$1.20 / 100G' -> 12.0. Per-each returns None."""
    if not cup:
        return None
    t = cup.lower().replace(",", "")
    m = re.search(r"\$\s*(\d+(?:\.\d+)?)\s*(?:/|per)\s*(\d+(?:\.\d+)?)?\s*(kg|g|ml|l)\b", t)
    if not m:
        return None
    price = float(m.group(1))
    qty = float(m.group(2) or 1)
    grams = qty * _MASS[m.group(3)]
    return round(price / grams * 1000, 4)


def per_kg(price: float | None, grams: float | None) -> float | None:
    if not price or not grams:
        return None
    return round(price / grams * 1000, 4)


def agrees(a: float | None, b: float | None, tol: float = 0.02) -> bool:
    if a is None or b is None:
        return False
    return abs(a - b) <= tol * max(a, b)
