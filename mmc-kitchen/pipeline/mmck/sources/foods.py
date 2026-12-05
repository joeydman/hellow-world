"""Offline food database for the tracker: AUSNUT 2023 plus AFCD Release 3 (both FSANZ).

AUSNUT 2023 holds the foods as Australians eat them (3,741 foods, including takeaway and mixed dishes)
with household measures (slice, cup, can). AFCD Release 3 adds analysed foods that AUSNUT does not list.
Output: data/build/foods.json, compact arrays, per 100 g.

Sources:
  https://www.foodstandards.gov.au/science-data/food-nutrient-databases/ausnut/data-files
  https://www.foodstandards.gov.au/science-data/food-nutrient-databases/afcd
"""
from __future__ import annotations

import json
import math
import re
from pathlib import Path

import pandas as pd

from ..fetch import DATA, Fetcher

AUSNUT_ZIP = "https://www.foodstandards.gov.au/sites/default/files/2026-03/AUSNUT%202023%20-%20All%20Files_0.zip"
AFCD_PROFILES = "https://www.foodstandards.gov.au/sites/default/files/2025-12/AFCD%20Release%203%20-%20Nutrient%20profiles.xlsx"
OUT = DATA / "build" / "foods.json"

# Output nutrient order. Units: kJ, g, mg as named.
KEYS = ["kj", "p", "f", "sf", "mf", "pf", "tf", "chol", "c", "s", "as", "fb", "na", "k", "ca", "fe", "alc", "caf", "o3"]
UNITS = {"kj": "kJ", "p": "g", "f": "g", "sf": "g", "mf": "g", "pf": "g", "tf": "g", "chol": "mg", "c": "g", "s": "g",
         "as": "g", "fb": "g", "na": "mg", "k": "mg", "ca": "mg", "fe": "mg", "alc": "g", "caf": "mg", "o3": "mg"}

AUSNUT_COLS = {
    "kj": "Energy with dietary fibre (kJ)", "p": "Protein (g)", "f": "Total fat (g)", "sf": "Total saturated fat (g)",
    "mf": "Total monounsaturated fat (g)", "pf": "Total polyunsaturated fat (g)", "tf": "Total trans fatty acids (mg)",
    "chol": "Cholesterol (mg)", "c": "Available carbohydrate, with sugar alcohols (g)", "s": "Total sugars (g)",
    "as": "Added sugars (g)", "fb": "Dietary fibre (g)", "na": "Sodium (Na) (mg)", "k": "Potassium (K) (mg)",
    "ca": "Calcium (Ca) (mg)", "fe": "Iron (Fe) (mg)", "alc": "Alcohol (g)", "caf": "Caffeine (mg)",
    "o3": "Total long chain omega 3 fatty acids (mg)",
}
AFCD_COLS = {
    "kj": "Energy with dietary fibre, equated (kJ)", "p": "Protein (g)", "f": "Fat, total (g)",
    "sf": "Total saturated fatty acids, equated (g)", "mf": "Total monounsaturated fatty acids, equated (g)",
    "pf": "Total polyunsaturated fatty acids, equated (g)", "tf": "Total trans fatty acids, imputed (mg)",
    "chol": "Cholesterol (mg)", "c": "Available carbohydrate, with sugar alcohols (g)", "s": "Total sugars (g)",
    "as": "Added sugars (g)", "fb": "Total dietary fibre (g)", "na": "Sodium (Na) (mg)", "k": "Potassium (K) (mg)",
    "ca": "Calcium (Ca) (mg)", "fe": "Iron (Fe) (mg)", "alc": "Alcohol (g)", "caf": "Caffeine (mg)",
    "o3": "Total long chain omega 3 fatty acids, equated (mg)",
}
MG_TO_G = {"tf"}  # trans fat is published in mg; the app works in g


def _norm(df: pd.DataFrame) -> pd.DataFrame:
    df.columns = [" ".join(str(c).split()) for c in df.columns]
    return df


def _num(v) -> float | None:
    try:
        x = float(v)
    except (TypeError, ValueError):
        return None
    return None if math.isnan(x) else x


def _row(r, cols: dict) -> list:
    out = []
    for k in KEYS:
        x = _num(r.get(cols[k]))
        if x is not None and k in MG_TO_G:
            x = x / 1000
        out.append(None if x is None else round(x, 3 if k == "tf" else 2))
    return out


def _measure_label(r) -> str:
    q = _num(r.get("Quantity")) or 1
    parts = [str(r.get(f"Descriptor {i}")).strip() for i in range(1, 5)]
    parts = [p for p in parts if p and p.lower() != "nan"]
    qty = int(q) if float(q).is_integer() else q
    vol = _num(r.get("Volume"))
    label = f"{qty} {' '.join(parts)}".strip()
    if vol and "ml" not in label.lower():
        label += f" ({int(vol) if float(vol).is_integer() else vol} mL)"
    return re.sub(r"\s+", " ", label)


DERIV = {"analysed": "A", "borrowed": "B", "recipe": "R", "imputed": "I", "label": "L", "calculated": "C"}


def _deriv(s) -> str:
    s = str(s or "").lower()
    for k, v in DERIV.items():
        if k in s:
            return v
    return "O"


def build(fetcher: Fetcher | None = None, out: Path = OUT) -> dict:
    fetcher = fetcher or Fetcher("ausnut")
    zip_path = fetcher.download(AUSNUT_ZIP)
    import zipfile
    root = zip_path.parent / "unzipped"
    if not root.exists():
        with zipfile.ZipFile(zip_path) as z:
            z.extractall(root)
    prof = next(root.rglob("*Food nutrient profiles.xlsx"))
    meas = next(root.rglob("*Food measures.xlsx"))
    an = _norm(pd.read_excel(prof, sheet_name="Food nutrient profiles", header=2))
    me = _norm(pd.read_excel(meas, sheet_name="AUSNUT 2023", header=2))
    missing = [c for c in AUSNUT_COLS.values() if c not in an.columns]
    if missing:
        raise RuntimeError(f"AUSNUT columns missing (format changed?): {missing}")

    afcd_path = Fetcher("afcd").download(AFCD_PROFILES)
    af = _norm(pd.read_excel(afcd_path, sheet_name="All solids & liquids per 100 g", header=2))
    af = af[af["Public Food Key"].astype(str).str.match(r"^F\d+")]

    foods, measures, seen_keys = [], {}, set()
    for _, r in an.iterrows():
        if pd.isna(r.get("Food name")):
            continue
        fid = f"a{int(r['Survey ID'])}"
        seen_keys.add(str(r.get("Public food key")))
        foods.append([fid, str(r["Food name"]).strip(), _deriv(r.get("Derivation")), _row(r, AUSNUT_COLS)])
    for _, r in me.iterrows():
        if str(r.get("Descriptor 1")).strip().lower() == "density" or pd.isna(r.get("Gram amount")):
            continue
        fid = f"a{int(r['Survey ID'])}"
        measures.setdefault(fid, []).append([_measure_label(r), round(float(r["Gram amount"]), 1)])
    added_afcd = 0
    for _, r in af.iterrows():
        key = str(r["Public Food Key"])
        if key in seen_keys:
            continue  # AUSNUT already carries this food, with measures
        foods.append([f"f{key[1:]}", str(r["Food Name"]).strip(), "A", _row(r, AFCD_COLS)])
        added_afcd += 1

    data = {
        "keys": KEYS, "units": UNITS,
        "sources": {
            "a": {"name": "AUSNUT 2023, FSANZ", "url": "https://www.foodstandards.gov.au/science-data/food-nutrient-databases/ausnut/data-files"},
            "f": {"name": "AFCD Release 3, FSANZ, Dec 2025", "url": "https://www.foodstandards.gov.au/science-data/food-nutrient-databases/afcd"},
        },
        "derivation": {"A": "analysed", "B": "borrowed from another food table", "R": "recipe calculation", "I": "imputed", "L": "from a label", "C": "calculated", "O": "other"},
        "foods": foods, "measures": measures,
        "counts": {"ausnut": len(an), "afcd_extra": added_afcd, "measures": sum(len(v) for v in measures.values())},
    }
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False))
    return data


def afcd_table() -> dict[str, list]:
    """AFCD Release 3 per 100 g in KEYS order, keyed by public food key (F...)."""
    path = Fetcher("afcd").download(AFCD_PROFILES)
    af = _norm(pd.read_excel(path, sheet_name="All solids & liquids per 100 g", header=2))
    af = af[af["Public Food Key"].astype(str).str.match(r"^F\d+")]
    return {str(r["Public Food Key"]): _row(r, AFCD_COLS) for _, r in af.iterrows()}
