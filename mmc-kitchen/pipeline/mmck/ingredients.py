"""Canonical ingredient master: load, validate and map MMC label names."""
from __future__ import annotations

import csv
import re
from pathlib import Path

from .fetch import DATA

REVIEWED = DATA / "reviewed"


def load(path: Path = REVIEWED / "ingredients.csv") -> dict[str, dict]:
    with open(path, newline="") as fh:
        rows = {r["id"]: r for r in csv.DictReader(fh)}
    for r in rows.values():
        r["cooked_yield"] = float(r["cooked_yield"]) if r["cooked_yield"] else None
        r["aliases"] = [a.strip() for a in r["mmc_aliases"].split("|") if a.strip()]
    return rows


def load_ignore(path: Path = REVIEWED / "mmc_ignore.csv") -> dict[str, str]:
    with open(path, newline="") as fh:
        return {r["mmc_name"]: r["treatment"] for r in csv.DictReader(fh)}


def norm(name: str) -> str:
    n = re.sub(r"\*", "", name.lower())
    return re.sub(r"\s+", " ", n).strip(" .\"'")


def alias_index(ingredients: dict[str, dict]) -> dict[str, str]:
    idx: dict[str, str] = {}
    for iid, r in ingredients.items():
        for a in r["aliases"]:
            if norm(a) in idx and idx[norm(a)] != iid:
                raise ValueError(f"Alias {a!r} maps to both {idx[norm(a)]} and {iid}")
            idx[norm(a)] = iid
    return idx


def classify(mmc_name: str, idx: dict[str, str], ignore: dict[str, str]) -> tuple[str, str | None]:
    n = norm(mmc_name)
    if not n:
        return "ignore", None  # stray punctuation on the label, e.g. a lone quote mark
    if n in idx:
        return "mapped", idx[n]
    if n in ignore:
        return ignore[n], None
    return "unmapped", None
