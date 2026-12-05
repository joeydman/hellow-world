# MMC Kitchen

Personal, non-commercial meal-prep planner that recreates My Muscle Chef meals at home.
See `PLAN.md` for scope, decisions and status, and `reports/` for the latest data-quality report.

    python -m venv .venv && source .venv/bin/activate
    pip install -e '.[test]'
    mmck all          # MMC + AFCD + prices + report
    pytest -q

Supermarket prices are fetched on your own computer: see the header of `local/fetch_supermarkets.py`.
