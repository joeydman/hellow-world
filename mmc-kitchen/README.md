# Joseph's Fitness Pal

Personal, non-commercial meal-prep planner that recreates My Muscle Chef meals at home.
See `PLAN.md` for scope, decisions and status, and `reports/` for the latest data-quality report.

    python -m venv .venv && source .venv/bin/activate
    pip install -e '.[test]'
    mmck all          # MMC + AFCD + prices + report
    pytest -q

Supermarket prices are fetched on your own computer: see the header of `local/fetch_supermarkets.py`.

## App

    mmck app                      # write data/build/app-data.json from the recipes
    cd app && npm install
    npm test                      # unit tests
    npm run build                 # dist/ (offline PWA) and dist-single/index.html (one file)
    node tests/e2e.mjs            # 360 px checks and screenshots

To install on a phone, serve `app/dist/` over HTTPS (for example GitHub Pages) and use Add to Home Screen.

## Tracker (replaces MyFitnessPal)

Version 0.6.0 (6 Dec 2026): closer MyFitnessPal match (filled icons, header streak and icons, raised + button with a quick menu, Add food tabs with one-tap plus buttons and an in-bar barcode button, Steps and Exercise tiles, choosable nutrient tiles, weight card, Discover grid, water cups, ring and sheet animations, haptics). Version 0.5.0: dark navy layout modelled on MyFitnessPal, five tabs (Dashboard, Diary, add, Plan, More),
MyFitnessPal history import (More, Import from MyFitnessPal), weigh-in and logging reminders, backup reminder,
theme and meal-goal settings. Installs over 0.4.0 and keeps your data (same app id and signing key).
Review: `reports/devils-advocate-2026-12-06.md`.

Tabs: Today, Diary, Add (+), Progress, Kitchen (the meal planner), More.

- Food search across 4,128 foods: AUSNUT 2023 and AFCD Release 3 (FSANZ, offline, with household measures),
  every MMC meal as bought and as home versions, your own foods, and online lookups (Open Food Facts for
  barcodes and Australian products, USDA FoodData Central). Online results are saved so they work offline.
- Barcode scanning through Google's code scanner (Android app only; no camera permission).
- Diary by meal, quick add, label entry (per serve or per 100 g, kJ or kcal), saved meals, copy from
  yesterday, exercise, water, notes, full nutrient table (energy, macros, saturated, trans, mono and poly fat,
  cholesterol, sugars, added sugars, fibre, sodium, potassium, calcium, iron, alcohol, caffeine, omega 3).
- Goals: rate presets as % of body weight a week, eating styles (Balanced, Heart healthy, Lower carb, High
  protein), protein, steps, water.
- Progress: weight trend, adaptive calorie burn from your own data, watch accuracy, 7 to 28 day nutrient
  averages, weekly habits, Garmin charts and raw data. Weekly check-in suggests one change at a time.
- Garmin Connect Personal API sync (Android app only). Paste the key in More, Garmin Connect. It stays on the
  phone and is left out of backups.
- Home-screen widgets: Today (calories left, protein, fibre, saturated fat), Quick add (scan or meal),
  Weight (trend and sparkline), Next meal. They update when the app saves; open the app on a new day.

Method and sources: PLAN.md section 14. The engine is in `app/src/track/engine.ts` with tests in
`app/tests/track.test.ts`.

## Android app (APK)

The Android app wraps the same build with Capacitor 7. Exports go through the Android share sheet,
so CSV and backup files can be saved to Files or Drive, or sent.

One-off setup: JDK 21, the Android SDK (platform 35, build tools 35) and `android/local.properties`
with `sdk.dir=...`. Release signing reads `android/keystore.properties` (not in git):

    storeFile=/path/to/mmc-kitchen-release.jks
    storePassword=...
    keyAlias=mmckitchen
    keyPassword=...

Build:

    cd app
    npm run apk        # vite build --mode android, cap sync, gradlew assembleRelease
    # -> android/app/build/outputs/apk/release/app-release.apk

Keep the keystore safe. Android only installs an update over the existing app when it is signed with
the same key. A differently signed build means uninstalling first, which deletes the app's saved plans
and log, so save a backup in More, Export and backup before that.
`node scripts/android-icons.mjs` regenerates the launcher icons and splash screens.
