# MMC Kitchen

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
