# Independent verification, 5 December 2026

Checker: independent re-derivation from `data/recipes/*.yaml`, `data/reviewed/ingredients.csv`, `data/afcd/afcd_r3.csv`, `data/reviewed/claims.yaml` and `data/build/app-data.json`, using a standalone script (PyYAML and csv only; the project's `mmck` package was not imported). No code or data files were changed.

Sample: `random.seed(20261205); random.sample(sorted(skus), 10)` over the 117 recipe file stems gave:

**BE007, SN031, DR016, PRO011, BE008, PRO013, SN051, CH110, DR020, PMB006**

Price checks were skipped: supermarket prices are not loaded yet.

## Summary

- **Clean: 1 of 10** (PMB006, with two minor notes). **With issues: 9 of 10.** Most of those are recipe-fidelity or method problems; the numbers themselves hold up.
- **Arithmetic is sound in all 10.** My own AFCD sums match the YAML `nutrition_per_serve` for every clone and every LDL-smart version, all eight nutrients, to within 0.05 (effectively exact). Every `calibration.checks` error and `ok` value matches mine, and every `pass` flag is honest (BE007 is correctly `pass: false`: energy out by 262.7 kJ against a 205.6 kJ limit, fat out by 9.3 g against 3 g).
- **app-data.json matches the YAML in all 10** (clone and LDL-smart ingredient ids and grams, both nutrition blocks, label, pass flag, swap claims, method step count, fridge days, `main` flag).
- **All swap claim keys exist** in claims.yaml. No red yeast rice, berberine or niacin anywhere in the 10 recipes.
- **LDL-smart targets:** all six mains meet saturated fat 5 g or less, protein at least the label and at least 40 g. PMB006 misses the 8 g fibre aim (7.6 g) and says so in a note. Two of the four non-mains miss "protein at least the MMC figure": DR016 (34.7 g vs 35) and DR020 (34.9 g vs 35), because the swap meant to fix it rounds to "add 0 g whey" and changes nothing. SN051 reaches 22.28 g against 22.3 g (0.02 g short, so within rounding) only after a swap that adds 0.9 g of raw chicken breast to a cookie.

**Worst issues**

1. SN051: LDL-smart cookie "adds 1 g chicken_breast to reach 22 g protein". Nonsensical in a cookies and cream cookie.
2. DR016 and DR020: LDL-smart protein target missed; the "add 0 g whey" swap is a no-op.
3. BE008: method adds the carrot, celery, onion and garlic raw at the end with no cooking step, and says to "slice" beef mince.
4. CH110: clone passes calibration through compensating errors. Chicken is 23% of ingoing weight against a stated 33% (and below noodles, though the label lists chicken first); fibre is 10.5 g vs the label's 2.3 g because of a whole-apple stand-in for apple juice, a soybean-paste proxy for gochujang and 24 g of garlic.
5. SN031 and SN051: the clone bakes are short of mass (74.8 g and 89.1 g ingoing for a 90 g and 92 g finished item) because glycerine, polydextrose, inulin and erythritol are left out; fibre is far below the label (0.5 vs 3.2 g; 1.1 vs 5.1 g).

## Method of checking

- Nutrition = sum over ingredients of grams / 100 x AFCD value, using the `afcd_id` from ingredients.csv. Every recipe ingredient's `state` matched the master's `state` (no mismatches).
- Calibration tolerances: protein 2 g, energy 8% of label, fat 3 g, carbs 5 g.
- Label percentage check: share of total ingoing weight (dry rice or pasta counted at `cooked_grams`; water not modelled) compared with the label percentage. The optimiser allows each ingredient plus or minus 30% of its scaled start, so deviations up to about 30% are by design; I only flag bigger ones or ones that break the label order.

## Per-SKU results

### BE007: Beef Massaman Curry With Basmati Rice (MEALS, 400 g)

| Nutrient | MMC label | Clone (mine) | Clone (YAML) | Clone minus label | Tolerance | In tolerance | LDL-smart (mine) | LDL-smart (YAML) |
|---|---|---|---|---|---|---|---|---|
| energy_kj | 2570 | 2307.3 | 2307.3 | -262.7 | 205.6 | NO | 2448.2 | 2448.2 |
| protein_g | 40.1 | 41.0 | 41 | +0.9 | 2.0 | yes | 47.9 | 47.9 |
| fat_g | 24.2 | 14.9 | 14.9 | -9.3 | 3.0 | NO | 12.1 | 12.1 |
| sat_fat_g | 15.9 | 7.3 | 7.3 | -8.6 | n/a |  | 4.0 | 4 |
| carbs_g | 57.3 | 60.2 | 60.2 | +2.9 | 5.0 | yes | 64.1 | 64.1 |
| sugars_g | 9.1 | 8.7 | 8.7 | -0.4 | n/a |  | 9.4 | 9.4 |
| fibre_g | 2.4 | 4.4 | 4.4 | +2.0 | n/a |  | 10.6 | 10.6 |
| sodium_mg | 1420 | 775.4 | 775.4 | -644.6 | n/a |  | 950.3 | 950.3 |

- Calibration: `pass: false`, honest (energy and fat out of tolerance). Saturated fat 7.3 g vs label 15.9 g, consistent with too little coconut fat.
- Label reading: main components present and in order. Beef 29% of ingoing vs 35% stated; rice 40% vs 33%; potato 6.9% vs 10% stated (31% under). Coconut cream at 28 g (7.4%) is low given it follows Vegetables (16%) on the label, which likely explains the fat gap. Ginger 11 g is heavier than onion 9.5 g though the label lists onion first.
- Mappings: `curry_paste` uses AFCD F005702 "Paste, soybean" (flagged proxy in the master). "Herbs" mapped to dried oregano (3.1 g), an unlikely herb for a massaman.
- LDL-smart: sat fat 4.0 g, protein 47.9 g, fibre 10.6 g. All targets met. Swaps (rice to 30% red lentils, coconut cream to light coconut milk, add 70 g chickpeas) are sensible and the claims exist.
- Method: beef and rice present. Step 2 cooks the potato with the rice rather than in the curry; step 6 is generic ("stir in any cream, yoghurt or greens"). Equipment and 3 fridge days fine.
- app-data.json: matches.

### SN031: Protein Muffin: Raspberry & White Choc Flavour (SNACKS, 90 g)

| Nutrient | MMC label | Clone (mine) | Clone (YAML) | Clone minus label | Tolerance | In tolerance | LDL-smart (mine) | LDL-smart (YAML) |
|---|---|---|---|---|---|---|---|---|
| energy_kj | 1277 | 1268.9 | 1268.9 | -8.1 | 102.2 | yes | 1167.2 | 1167.2 |
| protein_g | 16.1 | 16.0 | 16 | -0.1 | 2.0 | yes | 16.5 | 16.5 |
| fat_g | 14.2 | 14.3 | 14.3 | +0.1 | 3.0 | yes | 11.3 | 11.3 |
| sat_fat_g | 7.4 | 7.3 | 7.3 | -0.1 | n/a |  | 2.7 | 2.7 |
| carbs_g | 28.3 | 28.4 | 28.4 | +0.1 | 5.0 | yes | 28.4 | 28.4 |
| sugars_g | 15.7 | 21.6 | 21.6 | +5.9 | n/a |  | 21.5 | 21.5 |
| fibre_g | 3.2 | 0.5 | 0.5 | -2.7 | n/a |  | 0.5 | 0.5 |
| sodium_mg | 358 | 648.9 | 648.9 | +290.9 | n/a |  | 489.2 | 489.2 |

- Calibration: passes, honest. But sugars 21.6 vs 15.7 g, fibre 0.5 vs 3.2 g, sodium 649 vs 358 mg (+81%).
- Label reading: Humectant (Glycerine, third on the label) and Polydextrose are omitted; Glucose Syrup is folded into white sugar. Ingoing total is 74.8 g for a 90 g muffin, so the home muffin will bake out well under 90 g. White choc chips are 8.7% of ingoing vs 5% stated (+74%). Whole egg powder modelled as 2.1 g raw egg (the master notes this is deliberate).
- LDL-smart: protein 16.5 g (label 16.1), sat fat 2.7 g. Swaps (butter to olive oil, sour cream to high-protein yoghurt, salt down a quarter) sensible; claims exist. The butter method change mentions "a butter sauce ... garlic and herbs", boilerplate that does not apply to a muffin.
- Method: mentions whey and flour; oven, 5 fridge days fine.
- app-data.json: matches.

### DR016: Chocolate Flavoured Protein Shake (DRINKS, 375.2 g)

| Nutrient | MMC label | Clone (mine) | Clone (YAML) | Clone minus label | Tolerance | In tolerance | LDL-smart (mine) | LDL-smart (YAML) |
|---|---|---|---|---|---|---|---|---|
| energy_kj | 833 | 815.1 | 815.1 | -17.9 | 66.6 | yes | 815.1 | 815.1 |
| protein_g | 35 | 34.7 | 34.7 | -0.3 | 2.0 | yes | 34.7 | 34.7 |
| fat_g | 2.6 | 1.6 | 1.6 | -1.0 | 3.0 | yes | 1.6 | 1.6 |
| sat_fat_g | 1.8 | 1.0 | 1 | -0.8 | n/a |  | 1.0 | 1 |
| carbs_g | 8.3 | 9.1 | 9.1 | +0.8 | 5.0 | yes | 9.1 | 9.1 |
| sugars_g | 6.7 | 8.4 | 8.4 | +1.7 | n/a |  | 8.4 | 8.4 |
| fibre_g | 0.8 | 2.3 | 2.3 | +1.5 | n/a |  | 2.3 | 2.3 |
| sodium_mg | 533 | 127.5 | 127.5 | -405.5 | n/a |  | 127.5 | 127.5 |

- Calibration: passes, honest. Sodium 128 vs 533 mg (lower, not a problem).
- Label reading: an override replaces the industrial protein blend with skim milk, whey and cocoa; fair. Cocoa 6 g vs 1.3% of 375 g (4.9 g). The recipe totals 188 g against a 375 g MMC serve, and the method never says to add water or ice, though water is the first label ingredient.
- LDL-smart: identical to the clone. Protein 34.74 g, **below the 35 g label figure**. The only swap reads "add 0 g whey to reach 35 g protein" (grams 0.4) and the whey stays at 33.0 g, so it does nothing.
- Method: Nutribullet, 1 fridge day fine.
- app-data.json: matches.

### PRO011: Lemon & Herb Chicken With Roast Vegetables (MEALS, 350 g)

| Nutrient | MMC label | Clone (mine) | Clone (YAML) | Clone minus label | Tolerance | In tolerance | LDL-smart (mine) | LDL-smart (YAML) |
|---|---|---|---|---|---|---|---|---|
| energy_kj | 1850 | 1844.3 | 1844.3 | -5.7 | 148.0 | yes | 2126.9 | 2126.9 |
| protein_g | 40.5 | 40.5 | 40.5 | +0.0 | 2.0 | yes | 44.3 | 44.3 |
| fat_g | 14.5 | 14.4 | 14.4 | -0.1 | 3.0 | yes | 15.6 | 15.6 |
| sat_fat_g | 1.7 | 1.4 | 1.4 | -0.3 | n/a |  | 1.5 | 1.5 |
| carbs_g | 33.8 | 33.7 | 33.7 | -0.1 | 5.0 | yes | 41.6 | 41.6 |
| sugars_g | 17.5 | 15.5 | 15.5 | -2.0 | n/a |  | 15.8 | 15.8 |
| fibre_g | 6.5 | 6.5 | 6.5 | -0.0 | n/a |  | 9.9 | 9.9 |
| sodium_mg | 1280 | 1738.8 | 1738.8 | +458.8 | n/a |  | 1470.4 | 1470.4 |

- Calibration: passes, honest. Sodium 1739 vs 1280 mg (+36%).
- Label reading: potato, carrot, chicken, lemon and honey present and in order. Garlic is listed at **0.0 g** (optimised to zero) yet the method still says to cut and roast garlic. "Gluten (Wheat)", sixth on the label, is omitted. "Herbs (Parsley, Rosemary)" mapped to dried oregano and "Spices" to curry powder, both odd for lemon and herb.
- LDL-smart: protein 44.3 g, sat fat 1.5 g, fibre 9.9 g. Targets met. Salt and stock cut by a quarter, chickpeas added; claims exist.
- Method: chicken and potato present. Step 4 blends a cornflour sauce in the Nutribullet with no heating, so it will not thicken. Step 3 uses the generic "74 C (chicken) or to your liking (beef)" wording. 3 fridge days fine.
- app-data.json: matches.

### BE008: Spaghetti Bolognese (MEALS, 330 g)

| Nutrient | MMC label | Clone (mine) | Clone (YAML) | Clone minus label | Tolerance | In tolerance | LDL-smart (mine) | LDL-smart (YAML) |
|---|---|---|---|---|---|---|---|---|
| energy_kj | 1930 | 1945.9 | 1945.9 | +15.9 | 154.4 | yes | 1965.4 | 1965.4 |
| protein_g | 37.6 | 37.6 | 37.6 | +0.0 | 2.0 | yes | 42.7 | 42.7 |
| fat_g | 16.1 | 15.9 | 15.9 | -0.2 | 3.0 | yes | 10.2 | 10.2 |
| sat_fat_g | 6 | 5.8 | 5.8 | -0.2 | n/a |  | 3.1 | 3.1 |
| carbs_g | 39.9 | 39.6 | 39.6 | -0.3 | 5.0 | yes | 45.3 | 45.3 |
| sugars_g | 13.3 | 7.9 | 7.9 | -5.4 | n/a |  | 8.4 | 8.4 |
| fibre_g | 2.9 | 4.4 | 4.4 | +1.5 | n/a |  | 10.1 | 10.1 |
| sodium_mg | 1220 | 1108.6 | 1108.6 | -111.4 | n/a |  | 886.6 | 886.6 |

- Calibration: passes, honest. Sugars 7.9 vs 13.3 g.
- Label reading: fair. Tomatoes, paste, carrot, celery, onion, garlic, mince, spaghetti (43 g dry, 99 g cooked against 25% of ingoing), wine and the minor items all present. Crushed tomatoes mapped to whole canned tomatoes in juice: acceptable.
- LDL-smart: protein 42.7 g, sat fat 3.1 g, fibre 10.1 g. Targets met. 5-star mince, wholemeal pasta, salt and stocks cut, 20 g red lentils; all sensible, claims exist.
- Method: **step 1 says "Slice regular beef mince"; step 5 adds the carrot, celery, onion and garlic only at the end ("Add ... the pasta. Loosen with pasta water", 3 min) after the sauce has simmered**, so the soffritto is effectively raw. Stovetop, 3 fridge days fine.
- app-data.json: matches.

### PRO013: Peppercorn Steak With Chimichurri Roast Vegetables (MEALS, 390 g)

| Nutrient | MMC label | Clone (mine) | Clone (YAML) | Clone minus label | Tolerance | In tolerance | LDL-smart (mine) | LDL-smart (YAML) |
|---|---|---|---|---|---|---|---|---|
| energy_kj | 1840 | 1818.7 | 1818.7 | -21.3 | 147.2 | yes | 2085.1 | 2085.1 |
| protein_g | 51.9 | 52.2 | 52.2 | +0.3 | 2.0 | yes | 55.7 | 55.7 |
| fat_g | 9.6 | 7.7 | 7.7 | -1.9 | 3.0 | yes | 8.8 | 8.8 |
| sat_fat_g | 3.1 | 2.2 | 2.2 | -0.9 | n/a |  | 2.3 | 2.3 |
| carbs_g | 32.4 | 32.9 | 32.9 | +0.5 | 5.0 | yes | 40.4 | 40.4 |
| sugars_g | 12.1 | 8.6 | 8.6 | -3.5 | n/a |  | 8.9 | 8.9 |
| fibre_g | 6.1 | 11.1 | 11.1 | +5.0 | n/a |  | 14.5 | 14.5 |
| sodium_mg | 1410 | 2089.5 | 2089.5 | +679.5 | n/a |  | 1795.2 | 1795.2 |

- Calibration: passes, honest. Sodium 2090 vs 1410 mg (+48%); fibre 11.1 vs 6.1 g.
- Label reading: carrot, potato, beef present. Potato 32% of ingoing vs 22% stated (+45%). Gravy Powder (2.5%) is mapped to beef stock powder (AFCD 18,400 mg sodium per 100 g); gravy powder is mostly starch, so this drives the sodium excess. Green peppercorns mapped to 3.3 g ground black pepper (+45% on the stated 0.5%). Garlic 7.5 g heavier than onion 6.5 g though onion is listed first. Water (third on the label) is not in the recipe or the method, so the "gravy" is 9 g of stock powder with 4 g of liquid.
- LDL-smart: protein 55.7 g, sat fat 2.3 g, fibre 14.5 g. Targets met. Sodium still 1795 mg, above the MMC label.
- Method: a "peppercorn steak" uses `beef_diced_lean`, then says pan-sear "3 min a side" and slice, which suits a steak, not diced beef. 3 fridge days fine.
- app-data.json: matches.

### SN051: Protein Cookie: Cookies & Cream (SNACKS, 92 g)

| Nutrient | MMC label | Clone (mine) | Clone (YAML) | Clone minus label | Tolerance | In tolerance | LDL-smart (mine) | LDL-smart (YAML) |
|---|---|---|---|---|---|---|---|---|
| energy_kj | 1710 | 1670.7 | 1670.7 | -39.3 | 136.8 | yes | 1663.8 | 1663.8 |
| protein_g | 22.3 | 22.3 | 22.3 | -0.0 | 2.0 | yes | 22.3 | 22.3 |
| fat_g | 17.9 | 18.3 | 18.3 | +0.4 | 3.0 | yes | 18.1 | 18.1 |
| sat_fat_g | 9.5 | 10.2 | 10.2 | +0.7 | n/a |  | 3.1 | 3.1 |
| carbs_g | 35.7 | 36.0 | 36 | +0.3 | 5.0 | yes | 35.9 | 35.9 |
| sugars_g | 17.9 | 18.2 | 18.2 | +0.3 | n/a |  | 18.1 | 18.1 |
| fibre_g | 5.1 | 1.1 | 1.1 | -4.0 | n/a |  | 1.1 | 1.1 |
| sodium_mg | 302 | 318.8 | 318.8 | +16.8 | n/a |  | 156.9 | 156.9 |

- Calibration: passes, honest. Fibre 1.1 vs 5.1 g.
- Label reading: Dietary Fibre (Inulin, fourth on the label), erythritol, glycerine and creatine (1% stated) are omitted; wheat protein in the protein blend is modelled as whey. Ingoing 89.1 g for a 92 g baked cookie. Otherwise the order is broadly right.
- LDL-smart: sat fat 3.1 g (from 10.2). Protein 22.28 g vs 22.3 g label. **Swap "add 1 g chicken_breast to reach 22 g protein" (0.9 g raw chicken, claim protein_muscle) in a cookies and cream cookie.** The butter method change again refers to "a butter sauce ... garlic and herbs".
- Method: whey and flour mentioned; oven, 7 fridge days fine.
- app-data.json: matches.

### CH110: Honey Gochujang Chicken With Hokkien Noodles (MEALS, 380 g)

| Nutrient | MMC label | Clone (mine) | Clone (YAML) | Clone minus label | Tolerance | In tolerance | LDL-smart (mine) | LDL-smart (YAML) |
|---|---|---|---|---|---|---|---|---|
| energy_kj | 2190 | 2128.4 | 2128.4 | -61.6 | 175.2 | yes | 2374.0 | 2374 |
| protein_g | 40.3 | 40.5 | 40.5 | +0.2 | 2.0 | yes | 45.9 | 45.9 |
| fat_g | 10.7 | 8.6 | 8.6 | -2.1 | 3.0 | yes | 11.7 | 11.7 |
| sat_fat_g | 1.4 | 1.7 | 1.7 | +0.3 | n/a |  | 2.2 | 2.2 |
| carbs_g | 61 | 61.3 | 61.3 | +0.3 | 5.0 | yes | 61.9 | 61.9 |
| sugars_g | 18.1 | 18.2 | 18.2 | +0.1 | n/a |  | 18.7 | 18.7 |
| fibre_g | 2.3 | 10.5 | 10.5 | +8.2 | n/a |  | 13.4 | 13.4 |
| sodium_mg | 1460 | 1444.7 | 1444.7 | -15.3 | n/a |  | 1353.7 | 1353.7 |

- Calibration: passes, honest on the four checked nutrients. Fibre 10.5 vs 2.3 g (4.6 times the label).
- Label reading: **Chicken breast is 23% of ingoing (112 g raw) vs 33% stated, and lighter than the hokkien noodles (141 g, 29%), though the label lists chicken first.** Capsicum and noodles both sit at the +30% ceiling. Apple Juice is modelled as 38 g of raw whole apple; Gochujang as AFCD "Paste, soybean" (proxy); garlic 24 g. These three account for most of the fibre excess and, with the soybean paste protein, let the low chicken still hit 40.5 g protein.
- LDL-smart: protein 45.9 g, sat fat 2.2 g, fibre 13.4 g. Targets met. Salt-reduced soy, salt cut, 40 g edamame. The edamame swap cites `pulses_ldl`; the Ha 2014 meta-analysis behind that claim excluded soy, so the citation is a loose fit.
- Method: chicken and noodles present; wok, 3 fridge days fine.
- app-data.json: matches.

### DR020: Mango Coconut Flavoured Protein Shake (DRINKS, 374.4 g)

| Nutrient | MMC label | Clone (mine) | Clone (YAML) | Clone minus label | Tolerance | In tolerance | LDL-smart (mine) | LDL-smart (YAML) |
|---|---|---|---|---|---|---|---|---|
| energy_kj | 820 | 827.5 | 827.5 | +7.5 | 65.6 | yes | 827.5 | 827.5 |
| protein_g | 35 | 34.9 | 34.9 | -0.1 | 2.0 | yes | 34.9 | 34.9 |
| fat_g | 2.4 | 2.0 | 2 | -0.4 | 3.0 | yes | 2.0 | 2 |
| sat_fat_g | 1.9 | 1.5 | 1.5 | -0.4 | n/a |  | 1.5 | 1.5 |
| carbs_g | 8 | 9.4 | 9.4 | +1.4 | 5.0 | yes | 9.4 | 9.4 |
| sugars_g | 7.8 | 9.2 | 9.2 | +1.4 | n/a |  | 9.2 | 9.2 |
| fibre_g | 0 | 0.9 | 0.9 | +0.9 | n/a |  | 0.9 | 0.9 |
| sodium_mg | 422 | 118.2 | 118.2 | -303.8 | n/a |  | 118.2 | 118.2 |

- Calibration: passes, honest.
- Label reading: override (skim milk, whey, frozen mango, light coconut milk) is a fair home stand-in. Recipe totals 188 g against a 374 g serve and the method does not add water.
- LDL-smart: identical to the clone. Protein 34.92 g, **below the 35 g label figure**; the swap "add 0 g whey to reach 35 g protein" (grams 0.1) changes nothing.
- Method: Nutribullet, 1 fridge day fine.
- app-data.json: matches.

### PMB006: Butter Chicken Protein Meal Base (PROTEIN_MEAL_BASE, 225 g)

| Nutrient | MMC label | Clone (mine) | Clone (YAML) | Clone minus label | Tolerance | In tolerance | LDL-smart (mine) | LDL-smart (YAML) |
|---|---|---|---|---|---|---|---|---|
| energy_kj | 1350 | 1334.5 | 1334.5 | -15.5 | 108.0 | yes | 1450.1 | 1450.1 |
| protein_g | 41.4 | 41.6 | 41.6 | +0.2 | 2.0 | yes | 46.4 | 46.4 |
| fat_g | 12.4 | 13.2 | 13.2 | +0.8 | 3.0 | yes | 8.7 | 8.7 |
| sat_fat_g | 5.9 | 6.0 | 6 | +0.1 | n/a |  | 1.4 | 1.4 |
| carbs_g | 8.1 | 6.1 | 6.1 | -2.0 | 5.0 | yes | 15.9 | 15.9 |
| sugars_g | 4.3 | 4.4 | 4.4 | +0.1 | n/a |  | 6.1 | 6.1 |
| fibre_g | 2.3 | 4.2 | 4.2 | +1.9 | n/a |  | 7.6 | 7.6 |
| sodium_mg | 587 | 597.6 | 597.6 | +10.6 | n/a |  | 666.2 | 666.2 |

- Calibration: passes, honest.
- Label reading: fair. Chicken 62.9% of ingoing vs 62.98% (67% x 94%) stated; sauce components in order. Tomato 10.4% vs 7.9% stated (+31%, at the optimiser limit). Marinade "Seasoning" (mineral salts, natural flavours, smoke flavour) mapped to taco seasoning: a questionable choice but only 1.3 g.
- LDL-smart: protein 46.4 g, sat fat 1.4 g, fibre 7.6 g (under the 8 g aim; the YAML note says so). Cream to light evaporated milk plus cornflour, butter to olive oil, salt cut, chickpeas: sensible, claims exist.
- Method: chicken present (no carb, as expected for a meal base). Minor: thickened cream goes into the pressure cooker in step 3 rather than being stirred in afterwards. 3 fridge days fine.
- app-data.json: matches.

## Discrepancies

1. **SN051, LDL-smart swap adds chicken to a cookie.** Evidence: swap `from: null, to: [chicken_breast], grams: 0.9, rule: "add 1 g chicken_breast to reach 22 g protein"`, claim `protein_muscle`. Protein with it is 22.28 g vs label 22.3 g, so it still falls short by 0.02 g. Fix: restrict the protein top-up to protein powders (whey) for snacks and drinks, and treat a shortfall under 0.1 g as within rounding, or add 0.1 to 0.2 g whey.
2. **DR016, LDL-smart protein below the MMC figure; no-op swap.** Evidence: protein 34.74 g vs 35.0 g; swap "add 0 g whey to reach 35 g protein" with `grams: 0.4`, but LDL whey stays 33.0 g. Fix: apply the top-up to the ingredient list (whey 33.4 g gives about 35.0 g) and round the rule text to one decimal, or compare targets at one decimal.
3. **DR020, same as DR016.** Evidence: protein 34.92 g vs 35.0 g; swap `grams: 0.1`, whey unchanged at 36.0 g. Fix: as item 2.
4. **BE008, method cooks the vegetables too little and slices mince.** Evidence: step 1 "Slice regular beef mince"; step 5 "Add carrot, celery, brown onion and garlic, the regular beef mince and the pasta" (3 min) after the 5 min sauce simmer. Fix: sweat the onion, carrot, celery and garlic first (5 to 8 min), brown the mince, then add tomatoes and simmer; drop "slice" for mince in the method generator.
5. **CH110, clone under-represents chicken and over-represents fibre.** Evidence: chicken 112 g raw = 23% of ingoing vs 33% stated, below noodles 141 g (29%) despite being first on the label; fibre 10.5 g vs 2.3 g label; apple juice mapped to whole apple (F000110), gochujang to soybean paste (F005702), garlic 24 g. Fix: add an apple juice AFCD food and a gochujang entry from a store panel, then recalibrate with stated-percentage ingredients held closer (say plus or minus 15%) and label order enforced.
6. **SN031, clone omits label bulk and misses fibre, sugar and sodium.** Evidence: glycerine and polydextrose omitted; ingoing 74.8 g for a 90 g muffin; fibre 0.5 vs 3.2 g, sugars 21.6 vs 15.7 g, sodium 649 vs 358 mg; white choc chips 8.7% vs 5% stated. Fix: add glycerine and a fibre source (polydextrose or inulin) to the master, cap the choc chips at the stated 5%, and review salt plus baking powder (sodium). If kept, state the expected baked weight per muffin.
7. **SN051, fibre ingredient omitted.** Evidence: inulin (fourth label ingredient) absent, fibre 1.1 vs 5.1 g; ingoing 89.1 g for a 92 g cookie. Fix: add inulin (or psyllium) to the master and recalibrate.
8. **PRO013, gravy powder mapped to stock powder; sodium high; steak cut and liquid missing.** Evidence: `stock_beef` 9.0 g (AFCD F008933, 18,400 mg Na per 100 g); clone sodium 2090 vs 1410 mg (+48%), LDL-smart still 1795 mg; potato 32% vs 22% stated; method sears and slices "lean diced beef" as a steak and the sauce has no water. Fix: map gravy powder to a gravy-mix food or store panel, use a rump or sirloin steak ingredient, and add water to the gravy step.
9. **PRO011, zero-gram garlic and omitted gluten.** Evidence: `garlic` 0.0 g in the clone but named in method steps 1 and 2; "Gluten (Wheat)" not represented; sodium 1739 vs 1280 mg (+36%); cornflour sauce blended cold (step 4). Fix: set a small floor for label ingredients (or remove the method reference), consider adding vital wheat gluten, map "Herbs (Parsley, Rosemary)" to parsley or rosemary rather than dried oregano, and heat the sauce on the stovetop.
10. **DR016 and DR020, method does not make up the volume.** Evidence: recipes total 188 g against 375.2 g and 374.4 g MMC serves; water is the first label ingredient. Fix: add "top up with cold water or ice to about 375 mL" to the blend step.
11. **BE007, questionable mappings and method wording (calibration fail already flagged).** Evidence: curry paste on AFCD "Paste, soybean" (proxy); "Herbs" as 3.1 g dried oregano; potato 6.9% vs 10% stated; coconut cream 28 g (7.4%) after a 16% vegetable group; method step 2 cooks potato with the rice, step 6 generic. Fix: load a massaman paste store panel; raise the coconut cream bound, which should close much of the 9.3 g fat gap; move potato into the curry step.
12. **SN031 and SN051, irrelevant LDL method change.** Evidence: "For a butter sauce, warm the oil gently with the garlic and herbs" appears in baked snacks. Fix: use a baking-specific wording ("melt-and-mix with the olive oil in place of butter").
13. **CH110, claim fit for edamame.** Evidence: edamame swap cites `pulses_ldl` (Ha et al. 2014), which excluded soy. Fix: add a soy protein claim to claims.yaml or cite the swap as fibre only.
14. **PMB006, minor.** Evidence: marinade seasoning mapped to taco seasoning (1.3 g); cream is pressure cooked in step 3; LDL fibre 7.6 g (noted in the YAML). Fix: stir the cream in after pressure release; consider a plain smoked paprika and salt mapping.

No discrepancies were found in: nutrition arithmetic (all 10 clones and LDL-smart versions), pass flags, claim keys, banned supplements, or app-data.json entries.
