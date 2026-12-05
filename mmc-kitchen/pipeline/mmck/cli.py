"""mmck: MMC Kitchen data pipeline.

  mmck mmc      fetch MMC menu, product pages and offers; write snapshot
  mmck afcd     download AFCD Release 3 and write data/afcd/afcd_r3.csv
  mmck prices   build a price snapshot from raw supermarket responses and manual prices
  mmck recipes  draft, calibrate and write data/recipes/<SKU>.yaml (clone and LDL-smart)
  mmck foods    build data/build/foods.json (AUSNUT 2023 + AFCD R3) for the tracker
  mmck app      write data/build/app-data.json for the app
  mmck report   write reports/data-quality-<date>.md
  mmck all      mmc + afcd + prices + report
"""
from __future__ import annotations

import argparse
import json

from . import offers as offers_mod
from . import prices as prices_mod
from . import report, snapshot
from .fetch import Fetcher
from .sources import afcd, mmc

CLOUD_NOTE = "Not reachable from the cloud session by design (option 4c). Fetched by Joseph's local run."


def cmd_mmc() -> None:
    f = Fetcher("mmc")
    listings, pages, prov = mmc.fetch_all(f)
    offs = offers_mod.verify_offers(f)
    snap = snapshot.build_mmc_snapshot(listings, pages, prov, offs)
    prev = snapshot.previous("mmc")
    changes = snapshot.diff_prices(snap, prev)
    snapshot.write("mmc", snap)
    prev_dates = sorted(p.parent.name for p in snapshot.SNAP.glob("*/mmc.json") if p.parent.name < snapshot.today())
    snapshot.write("mmc_changes", {"previous": prev_dates[-1] if prev_dates else None, "changes": changes})
    print(f"MMC: {len(snap['singles'])} singles, {len(snap['bundles'])} bundles, {len(changes)} price changes")
    for o in offs:
        if o["status"] == "changed":
            print(f"  OFFER CHANGED: {o['label']}")


def cmd_afcd() -> None:
    df = afcd.build()
    print(f"AFCD: {len(df)} foods")


def cmd_prices() -> None:
    snap = prices_mod.build()
    snapshot.write("prices", snap)
    prices_mod.write_sku_file(snap)
    for st, s in snap["stores"].items():
        print(f"{st}: {s.get('status')} {len(s.get('items', {}))} items")


def cmd_recipes() -> None:
    from .recipes.build import build_all
    rs = build_all()
    ok = sum(r["clone"]["calibration"]["pass"] for r in rs)
    print(f"Recipes: {len(rs)} written, {ok} within label tolerance, {len(rs) - ok} outside")


def cmd_foods() -> None:
    from .sources import foods
    d = foods.build()
    c = d["counts"]
    print(f"Foods: {len(d['foods'])} ({c['ausnut']} AUSNUT 2023, {c['afcd_extra']} extra AFCD), {c['measures']} measures")


def cmd_app() -> None:
    from . import appdata
    d = appdata.build()
    print(f"App data: {len(d['products'])} products, {len(d['ingredients'])} ingredients -> {appdata.OUT}")


def cmd_report() -> None:
    unreachable = {s: CLOUD_NOTE for s in ("woolworths", "coles", "aldi", "harrisfarm")}
    print(report.build(unreachable))


def main() -> None:
    ap = argparse.ArgumentParser(prog="mmck")
    ap.add_argument("cmd", choices=["mmc", "afcd", "prices", "recipes", "foods", "app", "report", "all"])
    a = ap.parse_args()
    if a.cmd in ("mmc", "all"):
        cmd_mmc()
    if a.cmd in ("afcd", "all"):
        cmd_afcd()
    if a.cmd in ("prices", "all"):
        cmd_prices()
    if a.cmd in ("recipes", "all"):
        cmd_recipes()
    if a.cmd in ("foods", "all"):
        cmd_foods()
    if a.cmd in ("app", "all"):
        cmd_app()
    if a.cmd in ("report", "all"):
        cmd_report()


if __name__ == "__main__":
    main()
