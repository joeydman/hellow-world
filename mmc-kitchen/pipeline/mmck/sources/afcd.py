"""FSANZ Australian Food Composition Database (AFCD), Release 3 (Dec 2025).

Source: https://www.foodstandards.gov.au/science-data/food-nutrient-databases/afcd
Writes a compact per-100 g table (data/afcd/afcd_r3.csv) that is committed, so recipe
nutrition never depends on hand-typed values.
"""
from __future__ import annotations

from pathlib import Path

import pandas as pd

from ..fetch import DATA, Fetcher

RELEASE = "AFCD Release 3"
PAGE = "https://www.foodstandards.gov.au/science-data/food-nutrient-databases/afcd/australian-food-composition-database-download-excel-files"
BASE = "https://www.foodstandards.gov.au/sites/default/files/2025-12/AFCD%20Release%203%20-%20"
PROFILES = BASE + "Nutrient%20profiles.xlsx"
OUT = DATA / "afcd" / "afcd_r3.csv"

COLUMNS = {
    "Public Food Key": "afcd_id",
    "Food Name": "name",
    "Energy with dietary fibre, equated (kJ)": "energy_kj",
    "Protein (g)": "protein_g",
    "Fat, total (g)": "fat_g",
    "Total saturated fatty acids, equated (g)": "sat_fat_g",
    "Available carbohydrate, with sugar alcohols (g)": "carbs_g",
    "Total sugars (g)": "sugars_g",
    "Total dietary fibre (g)": "fibre_g",
    "Sodium (Na) (mg)": "sodium_mg",
    "Cholesterol (mg)": "cholesterol_mg",
    "Classification": "classification",
    "Derivation": "derivation",
}
NUMERIC = ["energy_kj", "protein_g", "fat_g", "sat_fat_g", "carbs_g", "sugars_g", "fibre_g", "sodium_mg", "cholesterol_mg"]


def build(fetcher: Fetcher | None = None, out: Path = OUT) -> pd.DataFrame:
    fetcher = fetcher or Fetcher("afcd")
    path = fetcher.download(PROFILES)
    df = pd.read_excel(path, sheet_name="All solids & liquids per 100 g", header=2)
    df.columns = [" ".join(str(c).split()) for c in df.columns]
    missing = [c for c in COLUMNS if c not in df.columns]
    if missing:
        raise RuntimeError(f"AFCD columns missing (format changed?): {missing}")
    df = df[list(COLUMNS)].rename(columns=COLUMNS)
    df = df[df["afcd_id"].astype(str).str.match(r"^F\d+")]
    for c in NUMERIC:
        df[c] = pd.to_numeric(df[c], errors="coerce")
    out.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(out, index=False)
    return df


def load(path: Path = OUT) -> pd.DataFrame:
    return pd.read_csv(path).set_index("afcd_id")
