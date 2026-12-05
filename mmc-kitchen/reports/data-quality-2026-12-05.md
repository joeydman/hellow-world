# Data-quality report, 2026-12-05

## Summary

| Source | Status | Date | Notes |
|---|---|---|---|
| My Muscle Chef | ok | 2026-12-05 | 117 singles, 55 bundles |
| FSANZ AFCD | ok | Release 3 (Dec 2025) | 1588 foods |
| woolworths | waiting for local run | | Not reachable from the cloud session by design (option 4c). Fetched by Joseph's local run. |
| coles | waiting for local run | | Not reachable from the cloud session by design (option 4c). Fetched by Joseph's local run. |
| aldi | waiting for local run | | Not reachable from the cloud session by design (option 4c). Fetched by Joseph's local run. |
| harrisfarm | waiting for local run | | Not reachable from the cloud session by design (option 4c). Fetched by Joseph's local run. |

## Blocked or unreachable sources

- No bot challenges recorded.
- **woolworths**: Not reachable from the cloud session by design (option 4c). Fetched by Joseph's local run.
- **coles**: Not reachable from the cloud session by design (option 4c). Fetched by Joseph's local run.
- **aldi**: Not reachable from the cloud session by design (option 4c). Fetched by Joseph's local run.
- **harrisfarm**: Not reachable from the cloud session by design (option 4c). Fetched by Joseph's local run.

## My Muscle Chef

- Single products: 117 (expected 117). Bundles: 55 (expected 55).
- Products without an ingredient list: 0 
- v1 marked BE031, CH003, PBE002 as having no ingredient list. Their lists are present on the site, stored in a separate RSC text row (a `$id` reference). They are now parsed from the label, so none needs reconstructing.
- Multi-serve packs found from `servingsPerPackage`: 11. Matches the brief's list.
- Products whose label states no percentages: 0 
- Products missing sodium on the panel: 0
- Bulk-discount eligible singles (`isBulkDiscountable`): 72 ({'MEALS': 71, 'BREKKIE': 1}).

### Price changes since the last snapshot

- First snapshot. Nothing to compare yet.

### Offers (re-checked this run)

| Offer | Status | Check | Source | Note |
|---|---|---|---|---|
| 30% off the first order | **verified** | found | https://www.mymusclechef.com/ | Shown on 5 Dec 2026 as a "Black Friday Offer" ("UP TO 40% off. 30% off your first order, 40% off your second"). The same page also shows a standing "15% OFF YOUR FIRST ORDER" banner. No end date found. Treat 30% as time-limited. The app also models 15% as the fallback. |
| 15% off the first order (standing banner) | **verified** | found | https://www.mymusclechef.com/ | Fallback if the Black Friday 30% has ended when the order is placed. |
| 40% off a second order within 14 days, minimum $99 | **verified** | found | https://www.mymusclechef.com/ | Part of the same Black Friday promotion. Optional in the model. |
| Free shipping on subscription (recurring) orders | **verified** | found | https://www.mymusclechef.com/black-friday | Free shipping on recurring deliveries is stated. The $99 minimum and the NSW condition were NOT found on the pages fetched. Shipping cost for one-off orders is also not yet sourced. |
| 15% off 25 or more eligible ready-to-eat meals in one order | **unverified** | found | https://www.mymusclechef.com/menu | The menu data marks 72 products as isBulkDiscountable and shows a bulk discount bar on the meals pages. The 15% rate and the 25-meal threshold were NOT found as text in the pages fetched (the bar text is rendered client side). Needs a manual check at checkout. |
| MMC meals keep 7 to 10 days | **unverified** | not_checkable | https://www.mymusclechef.com/menu | Product pages say "Keep refrigerated ... Freeze within use by date. Once frozen consume within 3 months". No 7 to 10 day figure found. The model uses the printed use-by date, with 7 days as an editable estimate. |
| Some MMC meals sold at Woolworths in store | **unverified** | not_checkable | https://www.woolworths.com.au/ | Woolworths cannot be reached from the cloud session. To be checked in the local supermarket run. |

## Ingredient master

- Canonical ingredients: 161. Mapped to AFCD: 161.
- AFCD proxies (closest food, needs a store nutrition panel override): 17
  - greek_yoghurt (AFCD has no Greek yoghurt; proxy is natural regular fat. Override with store NIP.)
  - hp_yoghurt (Proxy is AFCD increased-protein flavoured yoghurt. Override with store NIP (e.g. YoPRO/Chobani).)
  - coconut_oil (Proxy: AFCD vegetable oil understates saturated fat; override with store NIP.)
  - basmati_rice (AFCD has white rice only. LDL-smart: 30% red lentils)
  - arborio_rice (proxy)
  - pasta_filled (Proxy: fresh pasta; override with store NIP.)
  - black_beans (AFCD has no black beans; proxy is canned red kidney beans)
  - edamame (Proxy: AFCD soy bean entry; override with store NIP.)
  - hoisin (Proxy: oyster sauce; override with store NIP.)
  - dijon (Proxy: AFCD cream-style mustard)
  - curry_paste (AFCD has no curry pastes; proxy is soybean paste. Override with store NIP per paste.)
  - gochujang (Proxy: soybean paste)
  - chipotle_adobo (Proxy: tomato sauce)
  - satay_sauce (Proxy: peanut butter; override with store NIP)
  - almond_butter (Proxy: almond meal)
  - fennel_seed (AFCD has fresh fennel only; seeds used in grams, nutrition negligible)
  - popcorn_kernels (Proxy: commercial butter popcorn; override with NIP)
- MMC label lines: 1532. Mapped 1206, additive (ignored) 228, composite (expanded in Phase 2) 98, unmapped 0.
- Cooked-yield factors: 18, all tagged `estimate` until weighed at home.

## Prices

- No supermarket prices yet. Waiting for the first local run of `local/fetch_supermarkets.py`.

## Calibration

- Recipes: 117. Within tolerance (protein +-2 g, energy +-8%, fat +-3 g, carbs +-5 g): **91**. Outside: **26**.
- Method: label percentages to starting grams, one ingoing scale factor (0.85 to 1.40), then a bounded least-squares fit with each ingredient within +-30% of its start.
- Prior for unstated percentages: geometric fall-off 0.85 at top level (chosen on these labels: 0.6 gave 73 passes, 0.75 gave 79, 0.85 gave 81 before overrides), 0.6 inside composites.
- Overrides (reviewed, with reasons): BK021, BK022, BK023, DR016, DR017, DR018, DR019, DR020, JK003.

### Outside tolerance

| SKU | Product | Misses (got minus label) | Pattern (automatic guess) |
|---|---|---|---|
| BE007 | Beef Massaman Curry With Basmati Rice | energy -262.7, fat -9.3 | fat source understated by label order (oils or sauces listed without %) |
| BE058 | Chipotle Beef With Tex Mex Rice | energy -193.2, fat -3.3, carbs -7.2 | fat source understated by label order (oils or sauces listed without %) |
| BK018 | Bacon and Spinach Frittata | energy -164.3, carbs -8.3 | carb component larger than label order suggests |
| CH020 | Lemon Pepper Chicken With Pea Mash | energy -182.7, fat -8.5 | fat source understated by label order (oils or sauces listed without %) |
| CH029 | Peri Peri Chicken With Tomato Rice & Green Beans | fat -3.4 | fat source understated by label order (oils or sauces listed without %) |
| CH068 | Indian Green Chicken Curry With Basmati Rice & Kale | fat +3.8 | energy mix |
| CH087 | Chicken Tikka Masala With Basmati Rice & Kale | fat -7.8 | fat source understated by label order (oils or sauces listed without %) |
| CH099 | Hot & Spicy Crumbed Chicken With Mac & Cheese | protein -3.3, energy +188.3, fat +3.2 | protein density differs from AFCD raw values |
| MPI003 | Butter Chicken Protein Pie Twin Pack | energy -389.7, carbs -22.9 | carb component larger than label order suggests |
| MSR001 | Angus Beef Protein Sausage Roll Twin Pack | fat -3.2 | fat source understated by label order (oils or sauces listed without %) |
| PBE002 | Beef Ravioli With Napolitana Sauce LARGE | protein -4.6, carbs +5.6 | protein density differs from AFCD raw values |
| PMB001 | Thai Green Chicken Curry Protein Meal Base | fat +5.1, carbs -8.2 | carb component larger than label order suggests |
| PMB002 | Peri Peri Chicken Protein Meal Base | energy -184.5 | energy mix |
| PMB005 | Massaman Beef Protein Meal Base | energy -189.8, carbs -6.5 | carb component larger than label order suggests |
| PRO003 | Salsa Verde Chicken with Vegetables & Cauliflower Potato Mash | fat -6.0 | fat source understated by label order (oils or sauces listed without %) |
| PRO007 | Mexican Pulled Beef With Broccoli, Beans & Basmati Rice | fat -5.2 | fat source understated by label order (oils or sauces listed without %) |
| PRO014 | Braised Beef Steak With Vegetables & Caramelised Onion Gravy | energy -423.0, fat -6.8, carbs -11.9 | fat source understated by label order (oils or sauces listed without %) |
| PRO019 | Birria Beef With Pineapple Salsa & Corn Rice | fat -5.8 | fat source understated by label order (oils or sauces listed without %) |
| SN028 | Protein Cookie: Salted Caramel and Macadamia | energy -258.1, fat -8.1, carbs +5.4 | fat source understated by label order (oils or sauces listed without %) |
| SN043 | Protein Ball: Choc Hazelnut Truffle | protein +2.1, energy -76.4 | protein density differs from AFCD raw values |
| SN045 | Double Choc Fudge Recovery Bar | carbs +5.5 | energy mix |
| SN047 | Peanut Butter Choc Recovery Bar | carbs +6.3 | energy mix |
| SO002 | Chicken & Vegetable Soup | energy +92.1, fat +5.0 | energy mix |
| SO007 | Chicken and Corn Soup | energy +193.6, fat +6.3 | energy mix |
| VG005 | Spinach Ricotta Ravioli In Pumpkin Sauce | protein -2.6 | protein density differs from AFCD raw values |
| VN033 | Mushroom Stroganoff With Fettuccine | fat +4.6 | energy mix |

### Sodium

- Estimated from AFCD plus added salt, soy and stock. Median difference from label: -1%. Within 25% of label: 65 of 117.

## LDL-smart versions

- Main meals: 83.

| Per serve (median of mains) | Clone | LDL-smart |
|---|---|---|
| Saturated fat (g) | 6.2 | 2.6 |
| Protein (g) | 41.3 | 46.0 |
| Fibre (g) | 7.1 | 11.7 |
| Sodium (mg) | 1257.0 | 1089.7 |
| Energy (kJ) | 1986.6 | 2184.0 |

- Saturated fat 5 g or less: 82 of 83.
- Protein at least the MMC figure and at least 40 g: 83 of 83.
- Fibre 8 g or more: 67 of 83 (the rest get a side-salad note).

- Over 5 g saturated fat: VN013 Thai Yellow Curry With Tofu & Brown Rice (5.1 g).

## Version 1 findings

- $73 vs $169 per week, break-even by week 3 and about $4,800 a year are not re-checked yet. They need home prices (local run). Recipes are now calibrated, so this can run as soon as prices land.
