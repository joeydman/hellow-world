"""LDL-smart version: rule-based swaps, per-recipe overrides, then target fixing.

Targets per main meal (brief): saturated fat 5 g or less; protein at least the MMC figure and at
least 40 g; fibre 8 g or more where possible; sodium reported.
Never adds red yeast rice, berberine or niacin. Never produces a ketogenic version.
"""
from __future__ import annotations

from .families import PROTEIN
from .nutrition import table, totals

MAIN_CATEGORIES = {"MEALS", "FROZEN", "PROTEIN_MEAL_BASE", "SOUPS"}
MAIN_SKUS = {"BK018"}
SAT_MAX, FIBRE_MIN, MAIN_PROTEIN_MIN = 5.0, 8.0, 40.0
FORBIDDEN = {"red yeast rice", "berberine", "niacin"}

# from_id: [(to_id, ratio of from-weight)], claim id, plain reason
SWAPS = {
    "butter": ([("evoo", 0.8)], "butter_vs_olive", "butter to extra virgin olive oil at 80% of the weight"),
    "cream": ([("evap_milk_light", 1.0), ("cornflour", 0.03)], "sfa_ldl", "cream to light evaporated milk plus cornflour"),
    "sour_cream": ([("hp_yoghurt", 1.0)], "sfa_ldl", "sour cream to high-protein yoghurt"),
    "sour_cream_light": ([("hp_yoghurt", 1.0)], "sfa_ldl", "light sour cream to high-protein yoghurt"),
    "greek_yoghurt": ([("hp_yoghurt", 1.0)], "sfa_ldl", "full-fat Greek yoghurt to high-protein yoghurt"),
    "beef_mince_regular": ([("beef_mince_5star", 1.0)], "sfa_ldl", "regular mince to 5-star mince"),
    "beef_chuck": ([("beef_diced_lean", 1.0)], "sfa_ldl", "chuck to lean diced beef"),
    "chorizo": ([("LEAN", 1.0), ("paprika", 0.02), ("fennel_seed", 0.01)], "processed_meat",
                "chorizo to lean meat with smoked paprika and fennel"),
    "bacon": ([("LEAN", 1.0), ("paprika", 0.02), ("fennel_seed", 0.005)], "processed_meat",
              "bacon to lean meat with smoked paprika"),
    "pepperoni": ([("LEAN", 1.0), ("paprika", 0.02), ("fennel_seed", 0.01)], "processed_meat",
                  "pepperoni to lean meat with smoked paprika and fennel"),
    "cheddar": ([("parmesan", 0.4)], "sfa_ldl", "cheddar halved and swapped to parmesan"),
    "mozzarella": ([("parmesan", 0.4)], "sfa_ldl", "mozzarella halved and swapped to parmesan"),
    "haloumi": ([("haloumi", 0.5)], "sfa_ldl", "haloumi halved"),
    "fetta": ([("fetta", 0.5)], "sfa_ldl", "fetta halved"),
    "coconut_cream": ([("coconut_milk_light", 1.0)], "sfa_ldl", "coconut cream to light coconut milk"),
    "coconut_milk": ([("coconut_milk_light", 1.0)], "sfa_ldl", "coconut milk to light coconut milk"),
    "coconut_oil": ([("evoo", 1.0)], "sfa_ldl", "coconut oil to extra virgin olive oil"),
    "puff_pastry": ([("filo", 0.6), ("evoo", 0.05)], "sfa_ldl", "puff pastry to filo brushed with olive oil"),
    "pasta_white": ([("pasta_wholemeal", 1.0)], "wholegrain_ldl", "white pasta to wholemeal pasta"),
    "basmati_rice": ([("basmati_rice", 0.7), ("red_lentils", 0.3)], "pulses_ldl", "basmati rice becomes 30% red lentils"),
    "soy_sauce": ([("soy_sauce_rs", 1.0)], "sodium_bp", "salt-reduced soy sauce"),
    "mayo": ([("mayo_light", 1.0)], "sfa_ldl", "whole-egg mayonnaise to light mayonnaise"),
}
# Legume added where it fits the dish (dry or drained grams per serve)
SWEET = {"shake", "cookie", "muffin", "ball", "bar", "oat_slice", "snack"}
BAKED = {"cookie", "muffin", "bar", "oat_slice", "ball"}
ADD_LEGUME = {"curry": ("chickpeas", 70), "braise": ("red_lentils", 20), "mexican": ("black_beans", 60),
              "soup": ("red_lentils", 20), "stroganoff": ("chickpeas", 60), "stir_fry": ("edamame", 50),
              "meal_base": ("chickpeas", 60), "risotto": ("chickpeas", 60), "tray_roast": ("chickpeas", 60),
              "mash": ("chickpeas", 50), "pasta": ("red_lentils", 20), "lasagne": ("red_lentils", 20),
              "pasta_bake": ("red_lentils", 20), "ravioli": ("red_lentils", 20), "noodles": ("edamame", 40)}
SODIUM_CUT = {"salt", "stock_chicken", "stock_beef", "stock_veg", "fish_sauce"}
SODIUM_CUT_RATIO = 0.75
LEGUME_SERVE_COOKED_G = 65  # half of the ~130 g/day in Ha 2014; the rest comes from other meals
LEGUMES = {"chickpeas", "black_beans", "kidney_beans", "red_lentils", "edamame", "peas", "fava_beans", "tofu_firm"}
SAT_SOURCES_TRIM = ["coconut_milk_light", "curry_paste", "parmesan", "haloumi", "fetta", "cottage_cheese", "ricotta", "evap_milk_light", "eggs",
                    "milk", "dark_choc", "milk_choc_chips", "white_choc_chips", "coconut_milk_light", "pesto"]


HOW = {
    "evoo": "Use the olive oil wherever the recipe says butter. For a butter sauce, warm the oil gently with the garlic and herbs.",
    "evap_milk_light": "Whisk the cornflour into the cold evaporated milk, add it off the boil and simmer gently 2 min. Do not boil hard.",
    "hp_yoghurt": "Stir the high-protein yoghurt in off the heat so it does not split.",
    "red_lentils": "Rinse the red lentils and cook them with the rice. They take the same time.",
    "chickpeas": "Drain and rinse the chickpeas and stir them in with the vegetables.",
    "black_beans": "Drain and rinse the black beans and warm them with the other beans or vegetables.",
    "edamame": "Add the edamame for the last 3 min of cooking.",
    "filo": "Brush each filo sheet lightly with the olive oil and layer 3 sheets for the base and lid.",
    "pasta_wholemeal": "Cook the wholemeal pasta 1 to 2 min longer than white.",
    "coconut_milk_light": "Use light coconut milk where the recipe says coconut cream.",
    "paprika": "Season the lean meat with smoked paprika and crushed fennel seeds before browning.",
    "tofu_firm": "Press the extra tofu, cube it and brown it with the rest.",
    "whey": "Mix the extra whey in with the dry ingredients.",
}


def how_to(swaps: list[dict], lines: list[dict], family: str = "") -> list[str]:
    ids = {l["id"] for l in lines}
    seen: list[str] = []
    for sw in swaps:
        for t in sw.get("to") or []:
            txt = HOW.get(t)
            if t == "evoo" and family in BAKED:
                txt = "Use the olive oil in place of the butter, stirred into the wet ingredients (melt and mix)."
            if t == "whey" and family == "shake":
                txt = "Add the extra whey with the other powders before blending."
            if t == "red_lentils" and sw.get("from") != "basmati_rice":
                txt = ("Rinse the red lentils and simmer them in the sauce with 3 times their weight of water "
                       "for 15 min. They break down and thicken it.")
            if txt and t in ids and txt not in seen:
                seen.append(txt)
    return seen


def is_main(product: dict) -> bool:
    return product["category"] in MAIN_CATEGORIES or product["sku"] in MAIN_SKUS


def _lean_for(lines: list[dict]) -> str:
    ids = {l["id"] for l in lines}
    if ids & {"beef_mince_regular", "beef_mince_5star"}:
        return "beef_mince_5star"
    if ids & {"beef_diced_lean", "beef_chuck", "beef_strips", "beef_rump"}:
        return "beef_diced_lean"
    if "tofu_firm" in ids:
        return "tofu_firm"
    return "chicken_breast"


def _merge(lines: list[dict]) -> list[dict]:
    out: dict[str, dict] = {}
    for l in lines:
        if l["id"] in out:
            out[l["id"]]["grams"] += l["grams"]
        else:
            out[l["id"]] = dict(l)
    return [l for l in out.values() if l["grams"] > 0.05]


def _trim_sat(lines: list[dict], swaps_done: list[dict], tab) -> None:
    for iid in SAT_SOURCES_TRIM:
        t = totals(lines)
        if t["sat_fat_g"] <= SAT_MAX:
            return
        for l in lines:
            if l["id"] == iid:
                excess = t["sat_fat_g"] - SAT_MAX
                cut = min(l["grams"] * 0.5, excess / max(tab[iid][3], 1e-6))
                if cut > 0.1:
                    l["grams"] -= cut
                    swaps_done.append({"from": iid, "grams": round(cut, 1),
                                       "rule": f"reduce {iid} by {round(cut)} g for saturated fat", "claim": "sfa_ldl"})


def make(product: dict, family: str, clone_lines: list[dict], label: dict, override: dict | None = None) -> dict:
    override = override or {}
    main = is_main(product)
    lines = [{"id": l["id"], "grams": l["grams"]} for l in clone_lines]
    swaps_done = []
    lean = _lean_for(lines)
    skip = set(override.get("skip_swaps", []))

    new = []
    for l in lines:
        rule = SWAPS.get(l["id"])
        if not rule or l["id"] in skip:
            new.append(l)
            continue
        targets, claim, reason = rule
        for to, ratio in targets:
            to = lean if to == "LEAN" else to
            new.append({"id": to, "grams": l["grams"] * ratio})
        swaps_done.append({"from": l["id"], "to": [lean if t == "LEAN" else t for t, _ in targets],
                           "grams": round(l["grams"], 1), "rule": reason, "claim": claim})
    lines = _merge(new)

    for l in lines:
        if l["id"] in SODIUM_CUT and l["id"] not in skip:
            cut = l["grams"] * (1 - SODIUM_CUT_RATIO)
            l["grams"] -= cut
            swaps_done.append({"from": l["id"], "grams": round(cut, 1),
                               "rule": f"{l['id'].replace('_', ' ')} cut by a quarter", "claim": "sodium_bp"})

    for iid, g in (override.get("add") or {}).items():
        lines = _merge(lines + [{"id": iid, "grams": g}])
        swaps_done.append({"from": None, "to": [iid], "grams": g, "rule": f"recipe override: add {iid}", "claim": None})

    from ..ingredients import load as _load_ing
    _ing = _load_ing()
    legume_cooked = sum(l["grams"] * (_ing[l["id"]]["cooked_yield"] or 1) for l in lines if l["id"] in LEGUMES - {"peas"})
    if main and family in ADD_LEGUME and legume_cooked < LEGUME_SERVE_COOKED_G:
        leg, g = ADD_LEGUME[family]
        lines = _merge(lines + [{"id": leg, "grams": g}])
        swaps_done.append({"from": None, "to": [leg], "grams": g, "rule": f"add {leg.replace('_', ' ')} ({g} g) for fibre and LDL",
                           "claim": "soy_ldl" if leg == "edamame" else "pulses_ldl"})

    tab = table()
    notes = []

    if main:
        _trim_sat(lines, swaps_done, tab)

    # Protein: at least MMC, and at least 40 g for mains. Sweet and snack items get whey, never meat.
    p_target = max(float(label["protein_g"]), MAIN_PROTEIN_MIN if main else 0.0)
    t = totals(lines)
    boost = None
    if t["protein_g"] < p_target - 0.05:
        if family in SWEET:
            booster = "whey"
        elif family == "yoghurt_pot":
            booster = "hp_yoghurt"
        elif any(l["id"] in PROTEIN for l in lines):
            booster = lean
        else:
            booster = "tofu_firm"
        per_g = tab[booster][1]
        need = (p_target - t["protein_g"]) / per_g
        cur = next((l["grams"] for l in lines if l["id"] == booster), 0.0)
        cap = max(cur * 0.6, (180.0 if booster == "tofu_firm" else 120.0) if main else 15.0)
        add = min(need, cap)
        lines = _merge(lines + [{"id": booster, "grams": add}])
        boost = {"from": None, "to": [booster], "grams": 0.0, "rule": "", "claim": "soy_ldl" if booster == "tofu_firm" else "protein_muscle",
                 "_id": booster, "_cur": cur, "_max": cur + cap}
        swaps_done.append(boost)

    if main:
        _trim_sat(lines, swaps_done, tab)  # again, in case the protein top-up added saturated fat
    lines = [{"id": l["id"], "grams": _round(l["grams"])} for l in lines]
    lines = [l for l in lines if l["grams"] >= 0.2]
    if boost:
        # Rounding can undo a small top-up; step the booster up in its rounding unit until the target is met
        bl = next(l for l in lines if l["id"] == boost["_id"])
        for _ in range(400):
            if totals(lines)["protein_g"] >= p_target - 0.05 or bl["grams"] >= boost["_max"]:
                break
            g = bl["grams"]
            bl["grams"] = _round(g + (1.0 if g >= 20 else 0.5 if g >= 5 else 0.1))
        added = round(bl["grams"] - boost.pop("_cur"), 1)
        boost.pop("_max"); bid = boost.pop("_id")
        boost["grams"] = added
        boost["rule"] = f"add {added:g} g {bid.replace('_', ' ')} to reach {p_target:.0f} g protein"
    t = totals(lines)
    if main and t["sat_fat_g"] > SAT_MAX:
        notes.append(f"Saturated fat {t['sat_fat_g']} g is above the 5 g target after all swaps.")
    if main and t["fibre_g"] < FIBRE_MIN:
        notes.append(f"Fibre {t['fibre_g']} g is under the 8 g target. Add a side salad or extra vegetables.")
    if t["protein_g"] < p_target - 0.5:
        notes.append(f"Protein {t['protein_g']} g is under the {p_target:.0f} g target.")

    names = {l["id"] for l in lines}
    assert not any(f in n for n in names for f in FORBIDDEN)
    return {"ingredients": [{"id": l["id"], "grams": _round(l["grams"])} for l in lines], "swaps": swaps_done,
            "totals": totals([{"id": l["id"], "grams": _round(l["grams"])} for l in lines]), "notes": notes,
            "method_changes": how_to(swaps_done, lines, family),
            "targets": {"protein_g_min": p_target, "sat_fat_g_max": SAT_MAX if main else None,
                        "fibre_g_min": FIBRE_MIN if main else None}, "main": main}


def _round(g: float) -> float:
    from .calibrate import round_grams
    return round_grams(g)
