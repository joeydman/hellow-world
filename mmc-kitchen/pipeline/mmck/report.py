"""Markdown data-quality report written after each pipeline run."""
from __future__ import annotations

import collections
import json
from pathlib import Path

from .fetch import BLOCKED_FILE, DATA, ROOT
from .ingredients import alias_index, classify, load, load_ignore
from .prices import STAPLES, cup_mismatches
from .snapshot import SNAP, today
from .sources import mmc as mmc_src
from .sources.stores import STORES

REPORTS = ROOT / "reports"
EXPECTED_TWO_SERVE = {"MPI001", "MPI002", "MPI003", "MSR001", "PMB001", "PMB002", "PMB003", "PMB005",
                      "PMB006", "PP002", "SN053"}  # pies, meal bases, PP002, crunchy chicken bites (brief)


def _latest(name: str) -> tuple[str | None, dict | None]:
    dates = sorted(p.parent.name for p in SNAP.glob(f"*/{name}.json"))
    if not dates:
        return None, None
    return dates[-1], json.loads((SNAP / dates[-1] / f"{name}.json").read_text())


def build(cloud_unreachable: dict[str, str] | None = None) -> Path:
    d_mmc, mmc = _latest("mmc")
    d_prices, prices = _latest("prices")
    _, mmc_changes = _latest("mmc_changes")
    ing = load()
    lines = [f"# Data-quality report, {today()}", ""]

    # Summary
    lines += ["## Summary", "", "| Source | Status | Date | Notes |", "|---|---|---|---|"]
    if mmc:
        s = mmc["singles"]
        lines.append(f"| My Muscle Chef | ok | {d_mmc} | {len(s)} singles, {len(mmc['bundles'])} bundles |")
    else:
        lines.append("| My Muscle Chef | no data | | run `mmck mmc` |")
    afcd = DATA / "afcd" / "afcd_r3.csv"
    lines.append(f"| FSANZ AFCD | ok | Release 3 (Dec 2025) | {sum(1 for _ in open(afcd)) - 1} foods |" if afcd.exists()
                 else "| FSANZ AFCD | no data | | run `mmck afcd` |")
    blocked = json.loads(BLOCKED_FILE.read_text()) if BLOCKED_FILE.exists() else {}
    for st in STORES:
        info = (prices or {}).get("stores", {}).get(st, {})
        if st in blocked:
            lines.append(f"| {st} | BLOCKED | {blocked[st]['at'][:10]} | {blocked[st]['note']} |")
        elif info.get("status") == "ok":
            n = len(info["items"])
            lines.append(f"| {st} | ok | {info['date']} | {n} of {len(ing)} ingredients priced |")
        elif cloud_unreachable and st in cloud_unreachable:
            lines.append(f"| {st} | waiting for local run | | {cloud_unreachable[st]} |")
        else:
            lines.append(f"| {st} | no data | | |")
    lines.append("")

    # Blocked
    lines += ["## Blocked or unreachable sources", ""]
    if blocked:
        for k, v in blocked.items():
            lines.append(f"- **{k}**: status {v['status']} at {v['url']} on {v['at']}. {v['note']}")
    else:
        lines.append("- No bot challenges recorded.")
    for k, v in (cloud_unreachable or {}).items():
        lines.append(f"- **{k}**: {v}")
    lines.append("")

    # MMC
    if mmc:
        s = mmc["singles"]
        lines += ["## My Muscle Chef", ""]
        recon = [p["sku"] for p in s if p["ingredient_status"] == "reconstructed"]
        lines.append(f"- Single products: {len(s)} (expected 117). Bundles: {len(mmc['bundles'])} (expected 55).")
        lines.append(f"- Products without an ingredient list: {len(recon)} {recon if recon else ''}")
        v1 = sorted(mmc_src.RECONSTRUCTED)
        lines.append(f"- v1 marked {', '.join(v1)} as having no ingredient list. Their lists are present on the site, "
                     "stored in a separate RSC text row (a `$id` reference). They are now parsed from the label, "
                     "so none needs reconstructing.")
        multi = {p["sku"] for p in s if (p["page"]["servings_per_package"] or 1) > 1}
        lines.append(f"- Multi-serve packs found from `servingsPerPackage`: {len(multi)}. "
                     + ("Matches the brief's list." if multi == EXPECTED_TWO_SERVE else
                        f"Differs from the brief: extra {sorted(multi - EXPECTED_TWO_SERVE)}, missing {sorted(EXPECTED_TWO_SERVE - multi)}."))
        no_pct = [p["sku"] for p in s if p["page"]["ingredients"] and not any(i["pct"] for i in p["page"]["ingredients"])]
        lines.append(f"- Products whose label states no percentages: {len(no_pct)} {no_pct if no_pct else ''}")
        no_sod = [p["sku"] for p in s if p["page"]["panel_per_serve"].get("sodium_mg") is None]
        lines.append(f"- Products missing sodium on the panel: {len(no_sod)}")
        bulk = [p for p in s if p.get("is_bulk_discountable")]
        cats = collections.Counter(p["category"] for p in bulk)
        lines.append(f"- Bulk-discount eligible singles (`isBulkDiscountable`): {len(bulk)} ({dict(cats)}).")
        lines.append("")
        lines += ["### Price changes since the last snapshot", ""]
        if mmc_changes is None or mmc_changes.get("previous") is None:
            lines.append("- First snapshot. Nothing to compare yet.")
        elif not mmc_changes["changes"]:
            lines.append(f"- No changes since {mmc_changes['previous']}.")
        else:
            for c in mmc_changes["changes"]:
                lines.append(f"- {c['sku']} {c['name']}: {c['change']} {c.get('was', '')} to {c.get('now', '')}")
        lines.append("")
        lines += ["### Offers (re-checked this run)", "", "| Offer | Status | Check | Source | Note |", "|---|---|---|---|---|"]
        for o in mmc["offers"]:
            chk = (o.get("check") or {}).get("result", "")
            note = " ".join(str(o.get("note", "")).split())
            lines.append(f"| {o['label']} | **{o['status']}** | {chk} | {o.get('source_url') or ''} | {note} |")
        lines.append("")

    # Ingredients
    idx, ig = alias_index(ing), load_ignore()
    lines += ["## Ingredient master", ""]
    proxies = [f"{k} ({r['note'] or 'proxy'})" for k, r in ing.items() if r["match"] == "proxy"]
    lines.append(f"- Canonical ingredients: {len(ing)}. Mapped to AFCD: {sum(1 for r in ing.values() if r['afcd_id'])}.")
    lines.append(f"- AFCD proxies (closest food, needs a store nutrition panel override): {len(proxies)}")
    for p in proxies:
        lines.append(f"  - {p}")
    if mmc:
        c = collections.Counter()
        un = collections.Counter()
        for p in mmc["singles"]:
            for i in p["page"]["ingredients"]:
                t, _ = classify(i["name"], idx, ig)
                c[t] += 1
                if t == "unmapped":
                    un[i["name"]] += 1
        lines.append(f"- MMC label lines: {sum(c.values())}. Mapped {c['mapped']}, additive (ignored) {c['ignore']}, "
                     f"composite (expanded in Phase 2) {c['composite']}, unmapped {c['unmapped']}.")
        for n, k in un.most_common():
            lines.append(f"  - unmapped: {n} ({k})")
    yields = [k for k, r in ing.items() if r["cooked_yield"]]
    lines.append(f"- Cooked-yield factors: {len(yields)}, all tagged `estimate` until weighed at home.")
    lines.append("")

    # Prices
    lines += ["## Prices", ""]
    if not prices or not any(s.get("status") == "ok" for s in prices["stores"].values()):
        lines.append("- No supermarket prices yet. Waiting for the first local run of `local/fetch_supermarkets.py`.")
    else:
        for st, info in prices["stores"].items():
            if info.get("status") != "ok":
                continue
            miss = info.get("missing", [])
            weak = [k for k, v in info["items"].items() if (v.get("preferred") or {}).get("match") == "weak"]
            lines.append(f"- **{st}** ({info['date']}): priced {len(info['items'])}, missing {len(miss)}, weak matches {len(weak)}.")
            if miss:
                lines.append(f"  - missing: {', '.join(miss)}")
            if weak:
                lines.append(f"  - weak (check SKU): {', '.join(weak)}")
        mm = cup_mismatches(prices)
        lines.append(f"- Per-kg vs cup string disagreements over 2%: {len(mm)}")
        for m in mm:
            lines.append(f"  - {m['store']} {m['ingredient_id']}: {m['name']} ({m['pack_text']}) computed ${m['computed']}/kg, cup ${m['cup']}/kg")
        specials = []
        for st, info in prices["stores"].items():
            for iid in STAPLES:
                o = (info.get("items", {}).get(iid) or {}).get("preferred") or {}
                if o.get("on_special"):
                    specials.append(f"{iid} at {st}: ${o['price']} (was ${o['was_price']})")
        lines.append(f"- Staples on special: {', '.join(specials) if specials else 'none found'}")
    lines.append("")

    lines += ["## Calibration", "", "- Not run yet. Recipe calibration is Phase 2.", "",
              "## Version 1 findings", "",
              "- $73 vs $169 per week, break-even by week 3 and about $4,800 a year are not re-checked yet. "
              "They need home prices (local run) and calibrated recipes (Phase 2).", ""]

    REPORTS.mkdir(exist_ok=True)
    out = REPORTS / f"data-quality-{today()}.md"
    out.write_text("\n".join(lines))
    return out
