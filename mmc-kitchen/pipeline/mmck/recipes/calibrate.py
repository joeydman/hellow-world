"""Constrained least-squares calibration of ingredient grams to the MMC label.

Targets and tolerances (brief): protein +-2 g, energy +-8%, fat +-3 g, carbs +-5 g.
Each ingredient stays within +-30% of its label-derived starting weight (+-15% where the label
states the percentage).
Residuals are scaled by their tolerance so all four count equally. Sodium is a weak target
(it mostly moves salt, soy and stock) and is reported, not required.
"""
from __future__ import annotations

import numpy as np
from scipy.optimize import lsq_linear

from .nutrition import NUTRIENTS, table, totals

BOUND = 0.30
BOUND_STATED = 0.15  # tighter where MMC prints the percentage on the label
MIN_LINE_G = 0.2  # below this a line is dropped (a 0.1 g garlic is noise, not a step)
TOL = {"protein_g": ("abs", 2.0), "energy_kj": ("rel", 0.08), "fat_g": ("abs", 3.0), "carbs_g": ("abs", 5.0)}
SODIUM_WEIGHT = 0.15
REG_WEIGHT = 0.05  # gentle pull towards the label-derived start


def within(target: dict, got: dict) -> dict[str, dict]:
    res = {}
    for k, (kind, tol) in TOL.items():
        t, g = target[k], got[k]
        err = g - t
        lim = tol * t if kind == "rel" else tol
        res[k] = {"target": t, "got": round(g, 1), "err": round(err, 1), "limit": round(lim, 1), "ok": abs(err) <= lim}
    return res


def solve(lines: list[dict], target: dict, bound: float = BOUND, stated: float = BOUND_STATED) -> list[dict]:
    tab = table()
    x0 = np.array([max(l["start_grams"], 0.05) for l in lines])
    rows, b = [], []
    for k, (kind, tol) in TOL.items():
        j = NUTRIENTS.index(k)
        scale = tol * target[k] if kind == "rel" else tol
        scale = max(scale, 1e-6)
        rows.append([tab[l["id"]][j] / scale for l in lines])
        b.append(target[k] / scale)
    if target.get("sodium_mg"):
        j = NUTRIENTS.index("sodium_mg")
        s = max(target["sodium_mg"] * 0.2, 50) / SODIUM_WEIGHT
        rows.append([tab[l["id"]][j] / s for l in lines])
        b.append(target["sodium_mg"] / s)
    for i, xi in enumerate(x0):
        r = [0.0] * len(lines)
        r[i] = REG_WEIGHT / xi
        rows.append(r)
        b.append(REG_WEIGHT)
    bnd = np.array([min(bound, stated) if l.get("pct_stated") else bound for l in lines])
    lo, hi = x0 * (1 - bnd), x0 * (1 + bnd)
    sol = lsq_linear(np.array(rows), np.array(b), bounds=(lo, hi), method="bvls")
    return [{**l, "grams": float(g)} for l, g in zip(lines, sol.x)]


def round_grams(g: float) -> float:
    if g >= 20:
        return float(round(g))
    if g >= 5:
        return round(g * 2) / 2
    return round(g * 10) / 10


SCALE_RANGE = (0.85, 1.40)


def ingoing_scale(lines: list[dict], target: dict) -> float:
    """One factor for the whole recipe: label percentages are of ingoing weight, which is larger
    than the finished serve because of cooking losses. Proportions are unchanged."""
    base = totals([{**l, "grams": l["start_grams"]} for l in lines])
    num = den = 0.0
    for k, (kind, tol) in TOL.items():
        scale = tol * target[k] if kind == "rel" else tol
        num += base[k] * target[k] / scale ** 2
        den += base[k] ** 2 / scale ** 2
    f = num / den if den else 1.0
    return float(min(max(f, SCALE_RANGE[0]), SCALE_RANGE[1]))


def calibrate(draft: dict, label: dict) -> dict:
    target = {k: float(label[k]) for k in ("energy_kj", "protein_g", "fat_g", "carbs_g")}
    if label.get("sodium_mg") is not None:
        target["sodium_mg"] = float(label["sodium_mg"])
    start = totals([{**l, "grams": l["start_grams"]} for l in draft["ingredients"]])
    f = ingoing_scale(draft["ingredients"], target)
    scaled = [{**l, "start_grams": l["start_grams"] * f} for l in draft["ingredients"]]
    # Try to honour stated label percentages closely; fall back to the wider bound if the macros miss
    for stated in (BOUND_STATED, BOUND):
        solved = solve(scaled, target, stated=stated)
        for l in solved:
            l["grams"] = round_grams(l["grams"])
        solved = [l for l in solved if l["grams"] >= MIN_LINE_G]
        got = totals(solved)
        checks = within(target, got)
        if all(c["ok"] for c in checks.values()):
            break
    return {"ingredients": solved, "start": start, "scale": round(f, 3), "result": got, "checks": checks,
            "pass": all(c["ok"] for c in checks.values()), "stated_bound": stated,
            "sodium": {"label": label.get("sodium_mg"), "estimate": got["sodium_mg"]}}
