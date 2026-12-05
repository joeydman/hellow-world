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
