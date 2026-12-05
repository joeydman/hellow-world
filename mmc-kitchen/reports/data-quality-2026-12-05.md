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

- Canonical ingredients: 160. Mapped to AFCD: 160.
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
- MMC label lines: 1526. Mapped 1206, additive (ignored) 227, composite (expanded in Phase 2) 93, unmapped 0.
- Cooked-yield factors: 18, all tagged `estimate` until weighed at home.

## Prices

- No supermarket prices yet. Waiting for the first local run of `local/fetch_supermarkets.py`.

## Calibration

- Not run yet. Recipe calibration is Phase 2.

## Version 1 findings

- $73 vs $169 per week, break-even by week 3 and about $4,800 a year are not re-checked yet. They need home prices (local run) and calibrated recipes (Phase 2).
