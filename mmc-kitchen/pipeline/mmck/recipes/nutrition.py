"""Recipe nutrition from AFCD Release 3 (per 100 g, raw or as purchased)."""
from __future__ import annotations

from functools import lru_cache

import numpy as np

from ..ingredients import load
from ..sources import afcd

NUTRIENTS = ["energy_kj", "protein_g", "fat_g", "sat_fat_g", "carbs_g", "sugars_g", "fibre_g", "sodium_mg"]
LABEL_KEYS = {"energy_kj": "energy_kj", "protein_g": "protein_g", "fat_g": "fat_g", "sat_fat_g": "sat_fat_g",
              "carbs_g": "carbs_g", "sugars_g": "sugars_g", "fibre_g": "fibre_g", "sodium_mg": "sodium_mg"}


@lru_cache(maxsize=1)
def table() -> dict[str, np.ndarray]:
    """ingredient id -> nutrients per gram (vector in NUTRIENTS order)."""
    t = afcd.load()
    out = {}
    for iid, r in load().items():
        row = t.loc[r["afcd_id"]]
        out[iid] = np.array([float(row[n]) / 100.0 for n in NUTRIENTS])
    return out


def totals(lines: list[dict]) -> dict[str, float]:
    tab = table()
    v = sum((tab[l["id"]] * l["grams"] for l in lines), np.zeros(len(NUTRIENTS)))
    return {n: round(float(x), 1) for n, x in zip(NUTRIENTS, v)}
