# MMC Kitchen: plan (version 2)

Status: approved 25 Nov 2026. Phases 1 (cloud part), 2 and 3 done 5 Dec 2026. Prices and the cost model are deferred at Joseph's request.
Date: 25 Nov 2026. Branch: `ccr-ffc7ecdf-qpm9l1`.

## 1. Decisions from Phase 0

Joseph said "your call on all, 4c". These are the calls I made.

| # | Topic | Decision | Why |
|---|-------|----------|-----|
| 1 | Stack | Python 3.12 pipeline (httpx, pydantic, pandas, scipy, PyYAML, pytest). App: Vite + TypeScript + Preact, uPlot for charts, built to a single HTML file plus a PWA build. | Small bundle for a phone, no server, and the calibration needs scipy. |
| 2 | Where it runs | Mobile first, 360 px minimum. Two outputs from one build: (a) a claude.ai artifact, because Joseph uses the Claude mobile app, and (b) an installable offline PWA (GitHub Pages, if the repo plan allows it). | An artifact may not keep a service worker, so true offline needs (b). |
| 3 | Backend | None. The pipeline output is committed as versioned JSON and bundled into the app. Personal state (meal log, edited assumptions, manual prices) is kept on the device, with JSON export and import as the backup. In the artifact build, state goes in the artifact's own database so it survives across devices. | Nothing to host or secure. |
| 4 | Where scraping runs | 4c. MMC and FSANZ are fetched from this cloud session once their hosts are allowed. Woolworths, Coles, Aldi and Harris Farm are fetched by a script Joseph runs on his own computer (Playwright, his own browser profile), which writes to `data/raw/` and is pushed. | The supermarket sites are likely to want a real browser session. A real session is not a bypass. |
| 5 | Stores | All four, plus "MMC at Woolworths" as a channel. Locations: Woolworths Ashfield, Coles Five Dock, Aldi Ashfield, Harris Farm Ashfield (postcodes 2131 and 2046). Store IDs are found at runtime and recorded. Aldi has no full online price search, so Aldi uses its online product pages where they show a price, plus the manual price-entry screen. | Honest coverage beats invented prices. |
| 6 | Food | Nothing excluded by default. All 117 products are in the catalogue. The planner defaults to mains, with snacks, desserts and drinks filtered out. The app has an editable "won't eat" list for ingredients and products. | No dislikes stated. Easy to change later. |
| 7 | Refresh | Weekly, on Wednesday after the specials change. Each run keeps a dated snapshot. MMC and FSANZ can run as a scheduled cloud task. The supermarket run is a one-line command on Joseph's computer, with an in-app "prices are N days old" banner. | Specials run Wednesday to Tuesday at Woolworths and Coles. |
| 8 | Meal log, time value | Log each meal as cooked, eaten or skipped, with an optional 1 to 5 rating. The planner ranks meals Joseph actually cooks and rates well. Time value defaults to $0/h, with an editable rate (suggested $30/h) for the "is it worth it" view. | Keeps the logging quick enough to keep doing. |

## 2. Rules that apply to all fetching

- Raw responses are saved under `data/raw/<source>/<YYYY-MM-DD>/`. The same URL is never refetched within 24 h (cache check by URL hash and file time).
- At most 1 request per second per host, using a single shared rate limiter.
- User-Agent: `MMCKitchen/0.1 (personal, non-commercial meal-planning tool)`. The User-Agent and other headers are never spoofed.
- If a site returns a bot challenge, a CAPTCHA, a 403 or 429 after warm-up, or an Akamai, Incapsula or Cloudflare interstitial:
  - stop for that site
  - write it to `data/blocked.json` and to the data-quality report
  - ask Joseph for a manual export or another source.
- No stealth plugins, proxy rotation or CAPTCHA solvers.
- Every fetched number keeps its source URL, the fetch time and a confidence tag:
  - `checked`: read directly from the source
  - `derived`: computed from checked values
  - `estimate`: assumed or typed in, with a reason

## 3. Repository layout

```
mmc-kitchen/
  PLAN.md
  pipeline/                 Python package "mmck"
    fetch/                  http client, cache, rate limiter, block detector
    sources/
      mmc.py                menu RSC parser, product pages, bundles, offers
      woolworths.py         search API (run locally via Playwright session)
      coles.py              _next/data search (one slow attempt)
      aldi.py
      harrisfarm.py
      afcd.py               FSANZ AFCD loader
    model/                  pydantic schemas: Product, Ingredient, Sku, Price, Recipe
    calibrate.py            constrained least squares
    ldl_smart.py            swap rules and per-recipe overrides
    costing.py              cost model (pure functions, mirrored in TS)
    report.py               data-quality report
    cli.py                  `mmck fetch|build|report|all`
  data/
    raw/<source>/<date>/    raw responses, gzip JSON (not committed: about 5.5 MB per MMC run)
    reviewed/
      ingredients.csv       canonical ingredient master
      ingredient_skus.csv   canonical -> store SKUs, preferred SKU
      afcd_map.csv          canonical -> AFCD food ID, yield factor, reviewer note
      offers.yaml           MMC offers with URL and date checked
      manual_prices.csv     prices entered by hand (confidence: checked by Joseph)
    recipes/<SKU>.yaml      one per product
    snapshots/<date>/       built price and product snapshots (history)
    build/app-data.json     what the app bundles
  reports/data-quality-<date>.md
  tests/                    pytest
  local/                    scripts Joseph runs on his own computer
    fetch_supermarkets.py   Playwright, his browser profile, same rules
  app/                      Vite + Preact PWA
```

## 4. Phase 1: data pipeline

1. **My Muscle Chef**
   - Parse the `/menu` RSC payload (`self.__next_f.push([1,"..."])` lines as `id:JSON`).
   - Walk the payload for objects with `sku`, `slug`, `netPrice`, `grossPrice`, `hasSubProducts`, `menuHierarchy` and `nutritionalInfo`.
   - Expect 172 listings: 55 bundles and 117 singles.
   - The count test runs against a pinned fixture. A live run that finds a different count is reported as a menu change, not a failure.
   - From each `/products/<slug>` page, store the ingredient HTML (keeping the percentages), the serving size, the servings per pack and the per-serve panel.
   - Flag the 2-serve packs (pies, protein meal bases, PP002, crunchy chicken bites) from `servingsPerPackage`, not from a hard-coded list. Any mismatch with that list is reported.
   - Store bundle pack prices.
   - BE031, PBE002 and CH003 are marked `reconstructed`.
   - The offers in `offers.yaml` are re-checked against the homepage, FAQ and terms pages on each run. A changed offer is flagged. If an offer can't be found, it is marked `unverified` and excluded from defaults.
2. **Woolworths.** Search API POST as specified, run from Joseph's Playwright session. Long-run costing uses `WasPrice` when present, otherwise `Price`. Specials are kept as a separate field. Per-kg is parsed from `CupString` and cross-checked.
3. **Coles.** One slow attempt (`_next/data/<buildId>/.../search/products.json`), maximum 1 request per 3 s, from Joseph's session. If blocked, stop and offer (a) parsing cart or receipt exports, or (b) the manual entry screen (already planned).
4. **Aldi and Harris Farm.** Same rules. Harris Farm will be checked for a public product JSON feed first.
5. **Nutrition (AFCD).**
   - Download the current AFCD release (release 2 unless a newer one is live) from foodstandards.gov.au.
   - Every canonical ingredient maps to an AFCD food ID with a state (`raw`, `dry` or `as purchased`) and a cooked-yield factor. Starting yields: meat 0.75, rice 2.6, pasta 2.3, dried legumes 2.4. Each yield is cited or marked estimate.
   - Branded items with no AFCD match (for example whey or high-protein yoghurt) use the Nutrition Information Panel from the store listing, tagged `checked` with the URL.
6. **Ingredient master.** One canonical ingredient maps to many SKUs, with:
   - a preferred SKU
   - pack size
   - pantry or perishable
   - aisle.

   Price per kg is always computed from a SKU and never typed in.

Phase 1 tests: 117 singles parsed; every recipe ingredient has a price and an AFCD food; all prices are above 0; per-kg agrees with CupString within 2%; the cache refuses a refetch within 24 h; the block detector stops on challenge pages (tested on fixtures).

## 5. Phase 2: recipe engine

- `recipes/<SKU>.yaml` holds:
  - sku and family
  - clone ingredients (raw or dry g per serve, ordered as on the MMC list, with the stated %)
  - method
  - equipment (pressure cooker preferred for legumes and braises)
  - prep and cook time
  - fridge and freezer life
  - `ldl_overrides`
- Starting weights are derived from the MMC percentages and the serving size. Ingredients with no stated % are spread over the remainder in label order (descending).
- Calibration uses scipy `lsq_linear` with bounds of ±30% per ingredient. It minimises weighted error on protein, energy, fat and carbs.
- Pass criteria: protein ±2 g, energy ±8%, fat ±3 g, carbs ±5 g. Recipes that fail are listed in the test output and the report, never hidden.
- Sodium is estimated from AFCD plus the added salt and sauces, and reported against the label.
- The LDL-smart version applies the base swap rules from the brief, then the per-recipe overrides, then re-solves within bounds to keep protein at or above MMC and at least 40 g for mains. Targets are saturated fat 5 g or less and fibre 8 g or more where possible, with sodium reported.
- Hard exclusions, enforced by test: no red yeast rice, berberine or niacin, and no ketogenic variant.
- Health claims live in `claims.yaml`, each with an evidence tier (A, B or C) and a checkable citation, for example:
  - Mensink 2016 WHO
  - Hooper 2020 Cochrane
  - Ha 2014 CMAJ

  The app shows the tier on every claim. The footer says the app supplements, and does not replace, Joseph's GP at Campsie Medical Practice.

## 6. Phase 3: app

Features 1 to 9 as in the brief:
1. verdict
2. product catalogue
3. weekly planner with Sunday and Wednesday sessions
4. shopping list with the split-shop optimiser
5. prep-day timeline
6. price history and specials alerts
7. long-run cost model
8. meal log
9. CSV, PDF and share export

Mobile-first, 44 px tap targets, no horizontal scroll at 360 px. Every number has a source and date popover and a confidence tag.

The cost model lives in `costing.py` and is mirrored in TypeScript. Both versions run the same JSON test vectors, so they can't drift apart. The vectors cover:
- MMC week 1 = basket × 0.7
- pantry rounding to whole packs
- break-even week
- the 15% bulk discount, only on eligible meals and only at 25 or more per order.

## 7. Re-checking the version 1 findings

These are treated as hypotheses and re-computed from the new data:
- $73 vs $169 per week
- break-even by week 3
- about $4,800 a year

The Phase 3 verdict screen shows the new figures. The report gives the old and new figures side by side with the reason for each difference.

## 8. Quality gates and reporting

- A data-quality report after every pipeline run covering missing prices, failed calibrations, changed MMC prices and offers, and blocked sources.
- Small commits. At the end of each phase I send this plan's progress, the data-quality report and phone-width screenshots.
- Final check: a separate subagent re-derives 10 random recipes by hand against the MMC labels and store prices, and lists any discrepancies.

## 9. What I need from Joseph

1. Approve the network change for this cloud environment, which adds `www.mymusclechef.com` and `www.foodstandards.gov.au`. A prompt will appear.
2. After Phase 1 step 1, run `local/fetch_supermarkets.py` once on your computer. I will give exact steps: install, sign in, run, push.
3. Your OK on this plan.

## 10. Known risks

- MMC could change its RSC payload shape. The parser walks by key names rather than position, and fails loudly if it can't find them.
- Supermarket blocking. The fallbacks are manual entry and receipt parsing.
- AFCD gaps for branded products. These use the store Nutrition Information Panel, tagged.
- The ±30% bounds may stop some recipes from reaching tolerance. Those are reported, not forced.

## 11. Phase 1 status (5 Dec 2026)

Done in the cloud session:
- Fetch layer: 24 h cache, 1 request per second, honest User-Agent, stops on challenge pages. Tested.
- MMC: 172 listings (55 bundles, 117 singles), every product page, bundle pack prices, offers re-checked.
- AFCD Release 3 (Dec 2025, newer than the release 2 in the brief): 1,588 foods in `data/afcd/afcd_r3.csv`.
- Ingredient master: 160 canonical ingredients, all mapped to AFCD (17 as proxies with notes).
  All 1,526 MMC label lines are mapped, ignored as additives, or marked composite.
- Supermarket parsers, SKU chooser, price snapshot builder, `local/fetch_supermarkets.py`.
- `mmck all` and the data-quality report. 42 tests pass. 3 price tests skip until the local run.

Changes from the plan:
- Raw responses are not committed (size). Built snapshots in `data/snapshots/<date>/` are committed.
- BE031, PBE002 and CH003 do have ingredient lists. They sit behind an RSC `$id` reference that v1
  did not follow. None needs "reconstructed".
- The 30% first-order offer is currently a Black Friday promotion. The standing offer is 15%.
- Bulk 15% at 25 meals, free-shipping conditions ($99, NSW) and 7 to 10 day shelf life are not
  confirmed on the site text. They are marked unverified and off by default.

Waiting on Joseph: the first local supermarket run (steps in `local/fetch_supermarkets.py`).

## 12. Phase 2 status (5 Dec 2026)

- `data/recipes/<SKU>.yaml` for all 117 products: clone ingredients in label order (raw or dry grams,
  cooked grams where a yield applies), label percentages and where each line came from, calibration
  result, LDL-smart ingredients with every swap and its evidence claim, method steps with equipment
  and minutes, prep and cook time, fridge and freezer life.
- Calibration: 91 of 117 within tolerance. 26 are listed in the report with the size of each miss.
  The test `test_every_recipe_calibrates_to_label` fails on purpose and prints that list, as the brief asks.
- LDL-smart (83 mains): median saturated fat 6.2 g to 2.6 g, fibre 7.1 g to 11.7 g, protein 41 g to
  46 g, sodium 1257 mg to 1090 mg. 82 of 83 at 5 g saturated fat or less; 83 of 83 meet protein.
- Evidence: `data/reviewed/claims.yaml` (tiers A to C, each with a DOI or WHO link) and the GP footer.
- Overrides with reasons: `data/reviewed/recipe_overrides.yaml` (shakes, yoghurt pots, jerky).

Changes from the plan:
- Label parsing fixes found while calibrating: two-paragraph labels, sub-percentages that are relative
  to their parent ("Chicken (94%)" inside "Marinated Chicken (67%)"), allergen-only brackets.
- A single ingoing scale factor (0.85 to 1.40) is applied before the +-30% box, because label
  percentages are of ingoing weight, not the cooked serve. Proportions are unchanged.
- The clone uses regular mayonnaise; light mayonnaise is an LDL-smart swap (not in the brief's list).
- LDL-smart also cuts added salt, stock powder and fish sauce by a quarter, so sodium falls.
- The unstated-percentage prior (0.85) was chosen on these same labels. It is one parameter, and the
  report shows the pass count for each value tried.

## 13. Phase 3 status (5 Dec 2026)

Joseph asked on 5 Dec 2026 to set aside the cost and price analysis and finish the app. So the app is
built on recipes, nutrition and planning, and every price-dependent part waits for supermarket prices.

Built (`app/`, Vite + TypeScript + Preact, no backend):
- `mmck app` writes `data/build/app-data.json` (117 products, 161 ingredients, claims, offers), which
  the app bundles. Every figure carries a confidence tag (checked, derived, estimate) and a source
  sheet with its date.
- Screens: Home (verdict), Plan, Shop, Prep, Menu (catalogue and recipe detail), More (meal log,
  export and backup, settings, evidence, MMC prices and offers, about the data). GP footer on every screen.
- Verdict: average per meal, MMC label against the home version, for saturated fat, protein, fibre and
  sodium, with targets marked; protein a day against 150 g; what the planned meals would cost from MMC.
- Planner: 14 slots, Sunday cook (Monday to Wednesday) and Wednesday cook (Thursday to Sunday).
  Automatic fill ranks mains by your ratings, protein, saturated fat and fibre, avoids meals from the
  last 14 days and repeats across sessions, and honours won't-eat meals and ingredients. Meals eaten
  after their fridge life are marked freeze.
- Shopping list per session or week, grouped by aisle, raw or dry weights, ticks saved, pantry items
  set apart. Share, CSV and print.
- Prep timeline: one cook, shared equipment (one pressure cooker, air fryer and Nutribullet, two oven
  trays, two burners). Passive steps free the cook, rice and pasta cook alongside, times grow with
  portions. Clock times from an editable start. LDL-smart step changes listed. Print and CSV.
- Meal log: cooked, eaten or skipped, rating 1 to 5, note. Ratings feed the planner.
- Export: CSV of the plan, log, all recipes, shopping list and timeline; PDF by print; JSON backup and restore.
- Two builds: `app/dist/` is the installable offline PWA (service worker, manifest);
  `app/dist-single/index.html` is one file, published as a private claude.ai artifact. Inside the
  artifact, downloads and printing are blocked, so exports open as text with a Copy button.

Tests: `app/tests/logic.test.ts` (37 vitest tests: data bundle, sessions and fridge life, planner,
shopping list, timeline constraints, CSV, writing style with no dashes or emoji). `app/tests/e2e.mjs`
runs both builds in Chromium at 360 px, light and dark: no horizontal scroll, every tap target 44 px or
more, no console errors, logging and ticking work. Screenshots in `reports/screenshots/phase3/`.

Deferred (need supermarket prices): home cost on the verdict, split-shop optimiser, price history and
specials alerts for supermarkets (MMC price history shows once a second snapshot exists), long-run cost
model, the cost-model tests, and re-checking the version 1 findings.

Known limits:
- Personal state is kept in the browser (localStorage) with a backup file. In the artifact it is per
  browser. The artifact's `db` and `downloads` capabilities could make it sync and save files; not done yet.
- Method text is written for the MMC copy. The LDL-smart changes are listed above the steps, not
  merged into them.
- Prep times are estimates from the recipe templates, not measured.

## 14. Phase 4 plan: daily tracker that replaces MyFitnessPal (5 Dec 2026)

Joseph's ask: a complete MyFitnessPal replacement inside MMC Kitchen, with a similar layout, every food he
might meet, barcode scanning, Garmin Connect data, weight trend, clear "eat more, eat less, move more"
advice backed by evidence, and home-screen widgets. Feature-dense but clean.

### 14.1 The method, and why not the MyFitnessPal method

MyFitnessPal's model is: goal = estimated burn minus a fixed deficit, then "eat back" the exercise calories
the watch reports. Two problems, both well documented:

1. Wrist-worn energy expenditure is the least accurate thing these devices measure. Error above 30% (mean
   absolute percentage error) for every brand in a 2022 systematic review (Germini 2022, JMIR,
   doi:10.2196/30791). Accuracy varies by activity type (O'Driscoll 2020, BJSM, doi:10.1136/bjsports-2018-099643).
   For Garmin specifically, steps are valid, energy expenditure less so (Evenson and Spade 2020, J Meas Phys
   Behav, doi:10.1123/jmpb.2019-0035). Eating back watch calories therefore adds a large, biased error.
2. Logged intake is also biased low. In Lichtman 1992 (NEJM, doi:10.1056/NEJM199212313272701), people who
   believed they ate little under-reported by 47% on average. Labels themselves run a little high or low
   (Jumpertz 2013, Obesity, doi:10.1002/oby.20185).

What the app does instead (the method used in metabolic research to estimate free-living intake):

- **Trend weight.** Daily weigh-ins smoothed with an exponentially weighted moving average, so water and
  glycogen swings do not drive decisions. Daily weighing is linked to better outcomes (Steinberg 2015,
  J Acad Nutr Diet, doi:10.1016/j.jand.2014.12.011; self-monitoring review: Burke 2011, J Am Diet Assoc,
  doi:10.1016/j.jada.2010.10.008).
- **Adaptive expenditure.** Over the last 28 days: expenditure = average logged intake minus the energy in
  the change of trend weight. This is the energy-balance back-calculation of Hall and Chow 2011 (Am J Clin
  Nutr, doi:10.3945/ajcn.111.014399), who show it needs daily weights over 28 days or more to be precise
  (95% CI under 300 kcal a day). Any constant logging bias cancels out, because the same habits produce both
  the intake figure and the weight change.
- **Garmin as a prior, not the answer.** Until 28 days of data exist, the estimate starts from Garmin's total
  daily calories (BMR plus active) blended with a Mifflin-St Jeor estimate, and moves to the measured figure as
  days accumulate. The app shows how far the watch reads above or below the measured figure, so its exercise
  numbers can be read in context.
- **Energy per kilogram.** 7,700 kcal per kg of trend change is a rough figure; the static "3,500 kcal per pound"
  rule overstates long-term loss because expenditure adapts (Thomas 2013, Int J Obes, doi:10.1038/ijo.2013.51;
  Hall 2011, Lancet, doi:10.1016/S0140-6736(11)60812-X). The adaptive estimate is recalculated weekly, which
  absorbs that adaptation instead of assuming it away.
- **Rate targets.** Goal set as % of body weight per week. Loss of 0.5 to 1% per week to keep muscle (Helms
  2014, JISSN, doi:10.1186/1550-2783-11-20); about 0.7% per week preserved strength and gained lean mass in
  strength-trained athletes, where about 1.4% did not (Garthe 2011, IJSNEM 21(2):97-104). Presets: lose
  0.25 / 0.5 / 0.75% a week, recomposition (maintenance, trend within 0.1% a week), lean gain 0.25% a week.
- **Weekly check-in.** Every week the app compares the trend rate with the target and suggests one change:
  a calorie change sized from the gap (capped at 200 kcal a day per week), or a step target change, never both
  at once. Protein stays fixed at the target (1.6 g/kg or more; Morton 2018), and the three lifting sessions stay.
  Advice is worded as "suggested", and the app shows the numbers behind it.
- **LDL and liver lens (Joseph's GP results).** Saturated fat plus trans fat at or under 10% of energy (NHMRC
  and WHO), fibre 30 g a day (NHMRC adequate intake for men), sodium under 2,000 mg (NHMRC suggested dietary
  target). Cholesterol and trans fat are tracked and shown. Weight loss of 5 to 10% improves liver fat and
  enzymes (Romero-Gomez 2017, tier B, already in claims). The GP footer stays on every screen.

### 14.2 Data sources for "every food", ranked by accuracy

| Source | What | Where | Confidence |
|---|---|---|---|
| MMC Kitchen recipes | 117 calibrated home recipes, clone and LDL-smart | bundled | derived |
| AFCD Release 3 (FSANZ) | about 1,600 Australian foods, analysed | bundled, offline | checked |
| AUSNUT 2011-13 (FSANZ) | 5,740 foods as eaten in Australia, incl. takeaway, mixed dishes, with household measures | bundled, offline | checked (some values imputed by FSANZ) |
| Label entry | the Australian nutrition panel per 100 g, typed in | device | checked by you |
| Open Food Facts | barcode products, crowd-sourced, strong for packaged foods | online | estimate until checked |
| USDA FoodData Central | US generic, branded and restaurant foods | online, free key | checked (lab) or label |
| Quick add | calories and macros only | device | estimate |

Every logged item stores a nutrient snapshot and its source, so later database changes never rewrite history.
Restaurant chains without published data fall back to AUSNUT takeaway equivalents. Photo calorie estimation
is left out on purpose: its errors are larger than the decisions it would drive.

### 14.3 Feature list (MyFitnessPal parity, then more)

Parity: calorie goal, macro goals in grams or %, nutrient goals (heart healthy, low carb presets), diary by
breakfast, lunch, dinner, snacks; search, barcode, quick add, custom foods, saved meals, recent and frequent
foods, copy a meal or a day, water, notes, exercise from Garmin, steps, weight and measurements, progress
charts, nutrition reports by day and week, streaks and weekly habits, Discover.

More: planned MMC meals appear in the diary as one-tap entries; adaptive expenditure and weekly check-in;
watch-accuracy view; saturated fat, fibre and sodium against LDL targets every day; sleep, resting heart rate,
HRV, stress and Body Battery from Garmin on the Progress screen; "what to eat to close the gap" suggestions
from the MMC menu and your foods; every number with source and confidence; Android widgets (Today ring,
Quick add, Weight trend, Next meal).

### 14.4 Garmin

Garmin Connect Personal API (Joseph has a key). The key is typed into the app's Settings on the phone and
stored in app-private storage; it is never put in the repo or in chat. Flow (from Garmin's official client,
github.com/garmin/connect-personal-api-python): POST the key with `Authorization: ApiKey <key>` to
`/personalapitoken-service/personal-api/personal-api-key/token` on `personal.connectapi.garmin.com`, get a
JWT, then GET daily summaries, weight range, activities, sleep and HRV with `Authorization: Bearer`. Calls go
through Capacitor's native HTTP, so they only work in the Android app. Field mapping is defensive, with a
"raw data" view in Settings to fix any field name the first sync does not recognise.

### 14.5 Build order

1. Food database pipeline. 2. Tracker data layer and engine with tests. 3. Screens. 4. Garmin sync, barcode
scanner, online lookups. 5. Widgets, deep links, APK, end-to-end checks, screenshots.

### 14.6 Status (6 Dec 2026)

Built and shipped as Android 0.4.0 (versionCode 2, same signing key, installs over 0.3.0 and keeps data).

| Part | State | Tests |
|---|---|---|
| Food database: AUSNUT 2023 + AFCD R3, 4,128 foods, 6,207 measures | done | pytest test_foods |
| Full nutrients for MMC recipes (19 nutrients) | done | pytest |
| Engine: trend, adaptive expenditure, targets, check-in, habits, gaps | done | vitest track.test.ts |
| Search ranking, MMC foods, Open Food Facts and USDA mapping | done | vitest |
| Diary, quick add, label entry, saved meals, copy, water, exercise, notes | done | screenshots |
| Progress (weight, energy, nutrients, habits, Garmin), Goals, Discover | done | screenshots |
| Garmin Personal API sync, defensive field mapping, raw view | done against a fake server | vitest garmin.test.ts |
| Barcode scanner (ML Kit code scanner) | built, needs a phone to test | none possible here |
| Widgets (Today, Quick add, Weight, Next meal) and mmck:// deep links | built, needs a phone to test | APK manifest checked |

Not yet verified on a device: Garmin replies with real data (field names come from Garmin's sample client
and are mapped defensively; Progress, Garmin, Raw data shows exactly what arrives), the scanner, and widgets.
Widgets do not refresh in the background: they update whenever the app saves, and show "New day" until
the app is opened on a new day. Garmin sync runs when the app opens, at most every 3 hours.

### 14.7 Evidence currency check (6 Dec 2026)

| Topic | What is current | Change made | Confidence |
|---|---|---|---|
| LDL targets and diet | 2025 ESC/EAS focused update keeps the 2019 LDL goals; advises against supplements without proven safety and LDL effect | None to targets. Heart healthy preset (sat fat under 7%) stands. Supplement line added to the LDL guide | GREEN |
| Australian CVD risk | 2023 Australian guideline (Heart Foundation, RACGP endorsed), Aus CVD Risk calculator, 5-year risk | Not used in the app. Risk scoring stays with the GP | GREEN |
| Fatty liver (ALT) | EASL-EASD-EASO 2024 MASLD guideline: lifestyle first-line (weight loss, Mediterranean diet, exercise, little alcohol) | `liver_diet` claim now cites it (was Romero-Gomez 2017). The 7 to 10% weight-loss figure is not shown until checked against the full text | GREEN claim, YELLOW for any % figure |
| Australian Dietary Guidelines | NHMRC review still in progress; final publication now expected 2027 | Keep 2013 ADG and NRV targets; recheck in 2027 | GREEN |
| Protein per meal | Trommelen 2023: 100 g after training gave a larger, longer response than 25 g | Recomposition guide: daily total matters more than even splitting | GREEN |
| Soy, psyllium, sterols | Blanco Mejia 2019; Jovanovski 2018; Gylling 2014 EAS consensus and FSANZ 2 g claim | New claims `soy_ldl`, `psyllium_ldl`, `plant_sterols`; edamame and tofu additions cite `soy_ldl` | GREEN |

Searches: escardio.org (2025 focused update), MJA 2024;220(9) (Aus CVD guideline), J Hepatol doi 10.1016/j.jhep.2024.04.031, nhmrc.gov.au/ADG-review, Cell Rep Med doi 10.1016/j.xcrm.2023.101324.

### 14.8 Version 0.5.0 (6 Dec 2026)

MyFitnessPal-style restyle and rename to Joseph's Fitness Pal; MyFitnessPal CSV import; reminders; backup nudge; recipe method and protein fixes across all 117 recipes; evidence check (14.7). Tests: app 100 passed, e2e passed, pipeline 23 of 24 recipe tests (the label calibration test lists the 26 known misses, as before). Devil's advocate review in `reports/devils-advocate-2026-12-06.md`.
