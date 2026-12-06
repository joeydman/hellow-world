"""Cooking families: method templates, equipment, times and storage.

Each step is {text, equipment, minutes, passive}. `passive` steps (oven, pressure cooker, simmer)
let the Phase 3 prep-day timeline run other work in parallel.

Storage (home-cooked): 3 days in the fridge for mains (brief; consistent with NSW Food Authority
guidance to eat cooked leftovers within 2 to 3 days), freezer life as listed. Snacks vary.
"""
from __future__ import annotations

import re

PROTEIN = {"chicken_breast", "chicken_thigh", "chicken_mince", "beef_mince_regular", "beef_mince_5star", "beef_diced_lean",
           "beef_chuck", "beef_strips", "beef_rump", "lamb_diced", "pork_fillet", "tofu_firm", "eggs", "egg_whites"}
CARB = {"basmati_rice", "brown_rice", "arborio_rice", "pasta_white", "pasta_wholemeal", "pasta_filled", "noodles_hokkien",
        "potato", "sweet_potato", "quinoa", "wraps", "red_lentils"}

F = {}  # family -> template


def fam(name, equipment, prep, cook, fridge, freezer, steps, freeze_note=""):
    F[name] = {"equipment": equipment, "prep_min": prep, "cook_min": cook, "fridge_days": fridge,
               "freezer_months": freezer, "freeze_note": freeze_note, "steps": steps}


S = lambda text, eq, mins, passive=False: {"text": text, "equipment": eq, "minutes": mins, "passive": passive}

fam("curry", ["pressure cooker", "stovetop", "digital scale"], 15, 35, 3, 3, [
    S("Weigh everything. Dice {protein} into 3 cm pieces. Chop {veg}.", "bench", 10),
    S("Rinse the {carb} and cook it (pressure cooker, rice setting, or 12 to 15 min on the stove).", "pressure cooker", 15, True),
    S("Brown {protein} in batches in a little oil on saute, 4 to 5 min.", "stovetop", 8),
    S("Fry the aromatics and paste or spices for 1 to 2 min until fragrant: {sauce_spices}.", "stovetop", 3),
    S("Add {veg} and the liquids ({sauce_liquids}). Pressure cook {pc}, natural release 10 min.", "pressure cooker", 25, True),
    S("Stir in {dairy} off the boil and warm through gently. Season to taste.", "stovetop", 3),
    S("Portion into containers with the {carb}. Cool, lid and refrigerate within 2 hours.", "bench", 5),
])
fam("braise", ["pressure cooker", "slow cooker (alternative)", "digital scale"], 20, 60, 3, 3, [
    S("Weigh everything. Trim {protein} and cut into large chunks. Chop {veg}.", "bench", 12),
    S("Sear {protein} hard on saute in batches, 6 to 8 min.", "pressure cooker", 8),
    S("Add aromatics, spices and liquids: {sauce_spices}; {sauce_liquids}.", "pressure cooker", 4),
    S("Pressure cook 40 min, natural release 15 min (or slow cooker 7 to 8 h on low). Shred or slice.", "pressure cooker", 55, True),
    S("Meanwhile cook the {carb}.", "stovetop", 20, True),
    S("Reduce the sauce on saute if thin. Portion with {carb} and {veg}. Cool and refrigerate within 2 hours.", "bench", 8),
])
fam("pasta", ["stovetop", "digital scale"], 10, 30, 3, 3, [
    S("Weigh everything. Slice {protein}. Finely chop {aromatics}. Chop {veg}.", "bench", 8),
    S("Soften {aromatics} in a little oil over medium heat, 6 to 8 min.", "stovetop", 8),
    S("Add {protein} and brown, 6 to 8 min. {break_up}", "stovetop", 8),
    S("Add the sauce: {sauce_spices}; {sauce_liquids}. Simmer {simmer}, stirring now and then.", "stovetop", 15, True),
    S("Meanwhile boil the {carb} in salted water 1 min less than the packet time. Drain, keep a cup of pasta water.", "stovetop", 12, True),
    S("Add {veg} for the last 3 min. Add the pasta and loosen with a splash of pasta water.", "stovetop", 4),
    S("Portion. Cool and refrigerate within 2 hours.", "bench", 5),
], "Freezes well. Add a splash of water when reheating.")
fam("pasta_bake", ["oven", "stovetop", "digital scale"], 15, 40, 3, 3, [
    S("Weigh everything. Heat the oven to 200 C (180 C fan).", "bench", 5),
    S("Boil the {carb} 2 min under the packet time and drain.", "stovetop", 10, True),
    S("Cook {protein} and {veg} in a pan, 8 min.", "stovetop", 8),
    S("Make the sauce: {sauce_spices}; {sauce_liquids}. Combine with pasta and protein.", "stovetop", 6),
    S("Spread in a baking dish, top with the cheese and bake 20 min until golden.", "oven", 20, True),
    S("Cut into portions. Cool and refrigerate within 2 hours.", "bench", 5),
])
fam("lasagne", ["oven", "stovetop", "digital scale"], 25, 60, 3, 3, [
    S("Weigh everything. Brown {protein} with onion and garlic, 8 min.", "stovetop", 10),
    S("Add {veg} and the sauce items ({sauce_liquids}). Simmer 20 min.", "stovetop", 20, True),
    S("Make the white sauce: {sauce_spices}.", "stovetop", 8),
    S("Layer sheets, meat sauce and white sauce in a dish. Top with cheese.", "bench", 8),
    S("Bake at 180 C (160 C fan) for 40 min. Rest 10 min before cutting.", "oven", 50, True),
])
fam("ravioli", ["stovetop", "digital scale"], 10, 25, 3, 2, [
    S("Weigh everything. Brown {protein} if used, 6 min.", "stovetop", 8),
    S("Add {veg} and {sauce_liquids}. Simmer 15 min.", "stovetop", 15, True),
    S("Cook the {carb} 1 min under packet time, drain and fold through the sauce.", "stovetop", 6),
    S("Portion. Cool and refrigerate within 2 hours.", "bench", 5),
], "Filled pasta can go soft after freezing. Best eaten from the fridge.")
fam("stroganoff", ["stovetop", "digital scale"], 10, 25, 3, 3, [
    S("Weigh everything. Slice {protein} thinly. Slice {veg}.", "bench", 8),
    S("Cook the {carb}.", "stovetop", 12, True),
    S("Sear {protein} in a hot pan in batches, 2 to 3 min. Set aside.", "stovetop", 6),
    S("Cook {veg} until browned, then add {sauce_spices} and {sauce_liquids}. Simmer 5 min.", "stovetop", 10),
    S("Return {protein}, stir through the cream or yoghurt off the heat. Portion with {carb}.", "stovetop", 4),
], "Cream sauces can split when frozen. Stir well when reheating.")
fam("stir_fry", ["stovetop or wok", "pressure cooker (rice)", "digital scale"], 15, 20, 3, 3, [
    S("Weigh everything. Slice {protein} thinly. Cut {veg}. Mix the sauce: {sauce_liquids}.", "bench", 12),
    S("Cook the {carb} (pressure cooker rice setting or stovetop).", "pressure cooker", 15, True),
    S("Stir-fry {protein} over high heat in 2 batches, 3 to 4 min each.", "stovetop", 8),
    S("Stir-fry {veg} 2 to 3 min, add the sauce and {protein}, toss until glossy.", "stovetop", 4),
    S("Portion with {carb}. Cool and refrigerate within 2 hours.", "bench", 5),
])
fam("noodles", ["wok", "digital scale"], 15, 15, 3, 2, [
    S("Weigh everything. Slice {protein}. Cut {veg}. Mix the sauce: {sauce_liquids}.", "bench", 12),
    S("Loosen the {carb} in hot water 1 to 2 min and drain.", "stovetop", 3),
    S("Stir-fry {protein} over high heat, 4 min. Add {veg}, 2 min.", "stovetop", 6),
    S("Add the noodles and sauce, toss 2 min. Portion.", "stovetop", 3),
], "Noodles soften after freezing. Best from the fridge.")
fam("mexican", ["pressure cooker", "stovetop", "digital scale"], 15, 30, 3, 3, [
    S("Weigh everything. Finely chop {aromatics}. Chop {veg}. Rinse canned beans.", "bench", 10),
    S("Cook the {carb} with a pinch of the spice mix.", "pressure cooker", 15, True),
    S("Season {protein} with {sauce_spices}. Cook in a hot pan 6 to 8 min (or pressure cook 10 min and shred).", "stovetop", 10),
    S("Soften {aromatics} in a little oil, 5 min.", "stovetop", 5),
    S("Add the beans, {veg} and {sauce_liquids}. Simmer 5 min.", "stovetop", 5),
    S("Portion {carb}, beans, {protein} and toppings. Keep sour cream or mayo in a small pot.", "bench", 6),
])
fam("risotto", ["stovetop", "digital scale"], 10, 30, 3, 3, [
    S("Weigh everything. Dice {protein}. Chop {veg}. Finely chop {aromatics}.", "bench", 8),
    S("Cook {protein} in a pan 6 to 8 min. Set aside.", "stovetop", 8),
    S("Soften {aromatics} in the same pan, 5 min.", "stovetop", 5),
    S("Toast the {carb} 1 min, then add hot stock a ladle at a time for 18 min (quinoa: simmer 12 min covered).", "stovetop", 18),
    S("Stir in {veg}, {sauce_spices}, {sauce_liquids} and the protein.", "stovetop", 4),
    S("Portion. Cool and refrigerate within 2 hours.", "bench", 5),
])
fam("tray_roast", ["oven", "air fryer (small batches)", "digital scale"], 15, 35, 3, 3, [
    S("Weigh everything. Heat the oven to 220 C (200 C fan). Cut {carb} and {veg} into even pieces.", "bench", 12),
    S("Toss {carb} and {veg} with the oil and seasoning. Roast 30 to 35 min, turning once.", "oven", 35, True),
    S("Season {protein} with {sauce_spices}. Pan-sear 3 min a side, then finish in the oven 8 to 12 min to 74 C (chicken) or to your liking (beef). Rest 5 min.", "stovetop", 15),
    S("{sauce_step}", "stovetop", 3),
    S("Slice {protein} and portion with the roast vegetables. Sauce in a small pot.", "bench", 6),
])
fam("mash", ["stovetop", "pressure cooker (mash)", "digital scale"], 15, 30, 3, 3, [
    S("Weigh everything. Peel and cube {carb} or {veg} for the mash.", "bench", 10),
    S("Pressure cook the mash vegetables 8 min with 1 cup water (or boil 15 min). Drain and mash with the dairy.", "pressure cooker", 15, True),
    S("Season {protein} with {sauce_spices}. Pan-sear or grill, 5 to 6 min a side to 74 C for chicken.", "stovetop", 12),
    S("Steam the green vegetables 4 min. {sauce_step}", "stovetop", 5),
    S("Portion. Cool and refrigerate within 2 hours.", "bench", 5),
])
fam("crumbed", ["air fryer", "oven", "digital scale"], 20, 25, 3, 2, [
    S("Weigh everything. Slice {protein} into even pieces. Set up flour, egg and crumb bowls.", "bench", 10),
    S("Crumb the {protein}. Spray lightly with oil.", "bench", 8),
    S("Air fry at 200 C for 12 to 14 min, turning halfway, to 74 C inside.", "air fryer", 14, True),
    S("Roast or cook the {carb} and {veg} (oven 220 C, 30 min, or per the recipe).", "oven", 30, True),
    S("{sauce_step} Portion with the sauce in a small pot to keep the crumb crisp.", "stovetop", 6),
], "Re-crisp in the air fryer at 180 C for 5 to 8 min.")
fam("soup", ["pressure cooker", "digital scale"], 15, 25, 3, 3, [
    S("Weigh everything. Dice {protein} and {veg}.", "bench", 10),
    S("Saute onion, garlic and {sauce_spices} 3 min.", "pressure cooker", 4),
    S("Add {protein}, {veg}, stock and water. Pressure cook 10 min, quick release.", "pressure cooker", 20, True),
    S("{shred}Thicken with a cornflour slurry if wanted, season and portion.", "bench", 6),
])
fam("meal_base", ["pressure cooker", "digital scale"], 10, 25, 3, 3, [
    S("Weigh everything. Dice {protein}.", "bench", 6),
    S("Brown {protein} on saute, 5 min.", "pressure cooker", 6),
    S("Add the sauce parts: {sauce_spices}; {sauce_liquids}; {veg}. Pressure cook {pc}.", "pressure cooker", 25, True),
    S("Release the pressure, then stir in {dairy} on saute and warm through gently. Do not boil hard.", "pressure cooker", 3),
    S("Reduce until thick. Portion into 2 serves per batch as MMC does.", "bench", 5),
])
fam("pie", ["oven", "pressure cooker", "digital scale"], 25, 60, 3, 3, [
    S("Make the filling: brown {protein}, add {veg}, {sauce_liquids} and {sauce_spices}. Pressure cook {pc}. Stir in {dairy} once released. Cool completely.", "pressure cooker", 35, True),
    S("Line pie tins with pastry, fill, and top with pastry. Brush with egg or milk.", "bench", 12),
    S("Bake at 200 C (180 C fan) 30 to 35 min until golden.", "oven", 35, True),
], "Freeze baked pies. Reheat from frozen in the air fryer at 180 C for 25 min.")
fam("frittata", ["oven", "digital scale"], 10, 30, 3, 2, [
    S("Weigh everything. Heat the oven to 180 C (160 C fan). Cook {protein} if needed and wilt {veg}.", "stovetop", 8),
    S("Whisk the eggs with {sauce_liquids} and {sauce_spices}. Add the fillings and the {carb}.", "bench", 5),
    S("Pour into a lined dish and bake 25 to 30 min until just set.", "oven", 30, True),
    S("Cool, cut into portions and refrigerate.", "bench", 5),
])
fam("jerky", ["air fryer or oven", "digital scale"], 15, 240, 14, 3, [
    S("Freeze {protein} 1 hour, then slice 4 mm thick across the grain.", "bench", 15),
    S("Marinate in {sauce_liquids} and {sauce_spices} at least 4 hours or overnight.", "fridge", 240, True),
    S("Dry on racks at 70 C (oven door ajar or air fryer dehydrate) for 3 to 4 hours until leathery.", "oven", 210, True),
], "Keeps 2 weeks refrigerated in an airtight container.")
fam("cookie", ["oven", "digital scale"], 15, 14, 7, 3, [
    S("Weigh everything. Heat the oven to 180 C (160 C fan). Line two trays.", "bench", 5),
    S("Mix the wet ingredients, then the dry: {all}.", "bench", 8),
    S("Weigh the raw dough and divide it by the number of serves. Scoop even balls on the scale and flatten slightly.", "bench", 6),
    S("Bake 10 to 12 min. They firm as they cool. Each cookie weighs about 10% less once baked because water bakes off; the nutrition is per cookie, not per baked gram.", "oven", 12, True),
])
fam("muffin", ["oven", "digital scale"], 15, 22, 5, 3, [
    S("Weigh everything. Heat the oven to 180 C (160 C fan). Line a muffin tin.", "bench", 5),
    S("Whisk the wet ingredients, fold in the dry: {all}.", "bench", 8),
    S("Divide the raw batter evenly by weight and bake 20 to 22 min until a skewer comes out clean. Baked muffins weigh about 10% less; the nutrition is per muffin.", "oven", 22, True),
])
fam("ball", ["Nutribullet or food processor", "digital scale"], 15, 0, 14, 3, [
    S("Blend: {all}.", "Nutribullet", 5),
    S("Roll into balls by weight. Chill 30 min to firm.", "fridge", 30, True),
])
fam("bar", ["oven or fridge set", "digital scale"], 15, 20, 7, 3, [
    S("Weigh everything. Line a slice tin.", "bench", 4),
    S("Mix: {all}. Press firmly into the tin.", "bench", 8),
    S("Bake 18 to 20 min at 170 C (or chill 2 hours for a no-bake bar). Cut by weight once cool.", "oven", 20, True),
])
fam("oat_slice", ["oven", "digital scale"], 15, 25, 7, 3, [
    S("Weigh everything. Heat the oven to 170 C (150 C fan). Line a slice tin.", "bench", 4),
    S("Mix: {all}. Press into the tin.", "bench", 8),
    S("Bake 22 to 25 min until golden. Cool before cutting by weight.", "oven", 25, True),
])
fam("yoghurt_pot", ["digital scale"], 5, 0, 3, 0, [
    S("Weigh the yoghurt into pots. Keep the muesli parts in a separate small container: {all}.", "bench", 5),
], "Do not freeze.")
fam("shake", ["Nutribullet", "digital scale"], 3, 0, 1, 0, [
    S("Pour {water_ml} mL cold water into the jug. Swap up to half of it for ice for a thicker, colder shake.", "Nutribullet", 1),
    S("Add {all} and blend 30 seconds. Drink fresh, or refrigerate up to 24 hours.", "Nutribullet", 2),
], "Make fresh.")
fam("snack", ["air fryer or oven", "digital scale"], 5, 15, 7, 0, [
    S("Prepare: {all}. Air fry or roast until crisp (popcorn: stovetop in a lidded pot).", "air fryer", 15, True),
    S("Cool completely and store airtight in portions.", "bench", 3),
], "Store airtight at room temperature.")

RULES = [  # (regex on name or sku, family); first match wins
    (r"^DR", "shake"), (r"^BK02[123]", "yoghurt_pot"), (r"Oat Slice", "oat_slice"), (r"Frittata", "frittata"),
    (r"Protein Pie|Sausage Roll", "pie"), (r"^PMB", "meal_base"), (r"Jerky", "jerky"), (r"Cookie", "cookie"),
    (r"Muffin", "muffin"), (r"Protein Ball", "ball"), (r"Bar\b", "bar"), (r"^WL", "snack"),
    (r"Crumbed|Crunchy Chicken", "crumbed"), (r"^SO", "soup"), (r"Lasagne", "lasagne"), (r"Pasta Bake|Mac & Cheese", "pasta_bake"),
    (r"Ravioli|Tortellini", "ravioli"), (r"Stroganoff", "stroganoff"),
    (r"Curry|Masala|Massaman|Butter Chicken|Tikka", "curry"), (r"Quinoa|Risotto", "risotto"),
    (r"Steak With|Roast Potato", "tray_roast"), (r"Braised|Birria|Pulled|Red Wine", "braise"),
    (r"Noodle", "noodles"), (r"Penne|Fettuccine|Spaghetti|Bolognese|Carbonara|Pasta", "pasta"),
    (r"Teriyaki|Honey Soy|Mongolian|Korean|Japanese|Lemongrass|Satay", "stir_fry"),
    (r"Mexican|Chipotle|Burrito|Fajita|Enchilada|Tex Mex", "mexican"), (r"Risotto|Quinoa", "risotto"),
    (r"Mash", "mash"),
]


def family_for(sku: str, name: str) -> str:
    for pat, fam_name in RULES:
        if re.search(pat, sku) or re.search(pat, name):
            return fam_name
    return "tray_roast"


def cook_name(name: str) -> str:
    """'Capsicum, red' -> 'red capsicum'; 'Stock powder, chicken' -> 'chicken stock powder'."""
    n = re.sub(r"\s*\(.*?\)", "", name).strip()
    if "," in n:
        head, tail = [x.strip() for x in n.split(",", 1)]
        n = f"{tail} {head}"
    return n.lower()


def _names(ids, ingredients):
    return [cook_name(ingredients[i]["name"]) for i in ids]


def _join(xs):
    xs = list(dict.fromkeys(xs))
    if not xs:
        return "none"
    return xs[0] if len(xs) == 1 else ", ".join(xs[:-1]) + " and " + xs[-1]


AROMATICS = {"onion", "garlic", "ginger", "carrot", "celery", "leek", "shallot"}
DAIRY = {"cream", "evap_milk_light", "sour_cream", "sour_cream_light", "greek_yoghurt", "hp_yoghurt", "cream_cheese", "cream_cheese_light"}
MINCE = {"chicken_mince", "beef_mince_regular", "beef_mince_5star", "pork_mince", "lamb_mince"}
THICK = {"cornflour", "gravy_powder"}
NOT_COOKED = {"water"}  # handled by its own step, never named in a list
_NONE = re.compile(r"\bnone\b")


def _clean(text: str) -> str:
    """Drop sentences that name nothing ('Chop none.') and tidy what is left."""
    parts = re.split(r"(?<=[.])\s+", text.strip())
    keep = [p for p in parts if p and not _NONE.search(p)]
    out = " ".join(keep).strip()
    out = re.sub(r"\s*;\s*(?=[.;])", "", out)  # 'spices; .' after a dropped list
    out = re.sub(r"\(\s*\)", "", out)
    return re.sub(r"\s{2,}", " ", out).strip()


def method(family: str, lines: list[dict], ingredients: dict) -> list[dict]:
    ids = [l["id"] for l in sorted(lines, key=lambda l: -l["grams"]) if l["id"] not in NOT_COOKED]
    steps = F[family]["steps"]
    uses = lambda key: any("{" + key + "}" in st["text"] for st in steps)
    protein = [i for i in ids if i in PROTEIN]
    carb = [i for i in ids if i in CARB]
    if set(carb) - {"potato", "sweet_potato"} and set(carb) & {"potato", "sweet_potato"}:
        carb = [i for i in carb if i not in ("potato", "sweet_potato")]  # potato with rice cooks in the sauce
    aromatics = [i for i in ids if i in AROMATICS] if uses("aromatics") else []
    dairy = [i for i in ids if i in DAIRY] if uses("dairy") else []
    veg_like = {"bamboo_shoots", "chickpeas", "black_beans", "kidney_beans", "edamame", "sundried_tomato", "pineapple"}
    veg = [i for i in ids if (ingredients[i]["aisle"] in ("Fruit and veg", "Frozen") or i in veg_like) and i not in carb
           and i not in ("lemon_juice", "lime_juice") and i not in aromatics]
    rest = [i for i in ids if i not in set(protein) | set(carb) | set(veg) | set(aromatics) | set(dairy)]
    spices = [i for i in rest if ingredients[i]["aisle"] in ("Herbs and spices",) or i in ("garlic", "ginger", "curry_paste")]
    liquids = [i for i in rest if i not in spices]
    nm = lambda xs: _join(_names(xs, ingredients))
    mince_only = bool(protein) and all(p in MINCE for p in protein)
    water = sum(l["grams"] for l in lines if l["id"] == "water")
    if uses("sauce_step"):  # the oil goes on the roast or the pan, not in the sauce
        liquids = [i for i in liquids if not (i.endswith("_oil") or i == "evoo")]
    if set(liquids) & THICK or any(i.startswith("stock_") for i in liquids):
        sauce_step = (f"Make the sauce in a small pan: whisk {nm(liquids)} into about 150 mL cold water, "
                      "bring to a simmer and stir 2 min until thick.")
    else:
        sauce_step = f"Mix the sauce: {nm(liquids)}."
    fill = {"protein": nm(protein), "carb": nm(carb), "veg": nm(veg),
            "aromatics": nm(aromatics), "dairy": nm(dairy),
            "sauce_spices": nm(spices), "sauce_liquids": nm(liquids), "sauce_step": sauce_step,
            "all": nm(ids),
            "break_up": "Break up the mince with a spoon." if mince_only else "",
            "simmer": "15 min" if mince_only else "5 min",
            "shred": "Shred the chicken. " if set(protein) & {"chicken_breast", "chicken_thigh"} else "",
            "water_ml": str(int(round(water / 10) * 10)) if water >= 20 else "none",
            "pc": "25 min" if set(protein) & {"beef_diced_lean", "beef_chuck", "beef_strips", "beef_rump", "lamb_diced"} else "8 min"}
    out = []
    for st in steps:
        text = st["text"]
        if mince_only:  # mince is not sliced, diced or trimmed
            text = re.sub(r"(Slice|Dice|Trim) \{protein\}[^.]*\.\s*", "", text)
            text = text.replace("Dice {protein} and {veg}", "Dice {veg}")
        for key in ("protein", "carb", "veg", "aromatics", "dairy"):
            if fill[key] == "none":  # take an empty list out of a longer list before the sentence is judged
                text = re.sub(r"(the )?\{" + key + r"\}(, | and )", "", text)
                text = re.sub(r"(,| and) (the )?\{" + key + r"\}", "", text)
        text = _clean(text.format(**fill))
        if text:
            out.append({**st, "n": len(out) + 1, "text": text})
    return out
