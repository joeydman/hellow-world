"""Fetch supermarket prices from Joseph's own computer, in a real, visible Chrome window.

Why local: the supermarket sites are not reachable from the cloud session, and some expect a
normal browser session. This script drives a visible browser that you can see and interrupt.
It does NOT hide automation, spoof headers, rotate proxies or solve CAPTCHAs. If a store shows
a challenge, the script stops for that store, records it in data/blocked.json, and moves on.

Rules: 1 request per second (Coles 1 per 3 s), 24 h cache, personal non-commercial use.

Usage (from the mmc-kitchen folder):
    python -m venv .venv && source .venv/bin/activate      # Windows: .venv\\Scripts\\activate
    pip install -e . playwright
    python -m playwright install chromium                  # or use --chrome to use installed Chrome
    python local/fetch_supermarkets.py --stores woolworths --limit 5     # quick trial
    python local/fetch_supermarkets.py                                   # all stores, all items
    mmck prices && mmck report                             # build snapshot and report
    git add data/snapshots data/reviewed reports && git commit -m "Prices <date>" && git push
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path
from urllib.parse import quote

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "pipeline"))

from mmck.fetch import (BlockedError, MAX_AGE_S, RAW, is_blocked, looks_like_challenge,  # noqa: E402
                        record_block, save_raw)
from mmck.ingredients import load as load_ingredients  # noqa: E402
from mmck.prices import request_key  # noqa: E402
from mmck.sources.stores import WOOLWORTHS_SEARCH, woolworths_body  # noqa: E402

HOME = {
    "woolworths": "https://www.woolworths.com.au/",
    "coles": "https://www.coles.com.au/",
    "aldi": "https://www.aldi.com.au/",
    "harrisfarm": "https://www.harrisfarm.com.au/",
}
INTERVAL = {"woolworths": 1.0, "coles": 3.0, "aldi": 1.5, "harrisfarm": 1.0}

FETCH_JS = """async ([url, method, body]) => {
  const opts = {method, credentials: 'include', headers: {'Accept': 'application/json'}};
  if (body) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
  const r = await fetch(url, opts);
  return {status: r.status, text: await r.text()};
}"""


def cached(store: str, key: str) -> bool:
    base = RAW / store
    hits = list(base.glob(f"*/{key}.json.gz")) if base.exists() else []
    return any(time.time() - h.stat().st_mtime < MAX_AGE_S for h in hits)


def run_store(ctx, store: str, terms: list[str], ua: str) -> dict:
    stats = {"fetched": 0, "cached": 0, "blocked": False}
    if is_blocked(store):
        print(f"[{store}] recorded as blocked earlier. Skipping. Delete its entry in data/blocked.json to retry.")
        stats["blocked"] = True
        return stats
    page = ctx.new_page()
    page.goto(HOME[store], wait_until="domcontentloaded")
    html = page.content()
    if looks_like_challenge(200, html[:20000]) and len(html) < 20000:
        record_block(store, HOME[store], 200, "Challenge on home page in local browser. Stopped.")
        print(f"[{store}] challenge page on load. Stopped for this store.")
        stats["blocked"] = True
        return stats
    if store == "woolworths":
        input(f"[{store}] If you want local prices, set your store (Ashfield) in the window, then press Enter here.")
    build_id = None
    if store == "coles":
        build_id = page.evaluate("() => window.__NEXT_DATA__ && window.__NEXT_DATA__.buildId")
        if not build_id:
            record_block(store, HOME[store], 0, "No Next.js buildId found. Site shape changed.")
            print("[coles] no buildId; stopping.")
            return stats

    for term in terms:
        key = request_key(store, term)
        if cached(store, key):
            stats["cached"] += 1
            continue
        t0 = time.monotonic()
        try:
            if store == "woolworths":
                url, method, body = WOOLWORTHS_SEARCH, "POST", woolworths_body(term)
                res = page.evaluate(FETCH_JS, [url, method, body])
            elif store == "coles":
                url, method, body = f"https://www.coles.com.au/_next/data/{build_id}/en/search/products.json?q={quote(term)}", "GET", None
                res = page.evaluate(FETCH_JS, [url, method, body])
            elif store == "harrisfarm":
                url = f"https://www.harrisfarm.com.au/search/suggest.json?q={quote(term)}&resources[type]=product&resources[limit]=10"
                method, body = "GET", None
                res = page.evaluate(FETCH_JS, [url, method, body])
            else:  # aldi: load the results page and keep the product-search JSON it requests
                url, method, body = f"https://www.aldi.com.au/results?q={quote(term)}", "GET", None
                captured = []
                handler = lambda r: captured.append(r) if ("product" in r.url and "json" in (r.headers.get("content-type") or "")) else None
                page.on("response", handler)
                page.goto(url, wait_until="networkidle")
                page.remove_listener("response", handler)
                bodies = []
                for r in captured:
                    try:
                        bodies.append((r.url, r.status, r.text()))
                    except Exception:
                        pass
                if not bodies:
                    res = {"status": 204, "text": json.dumps({"note": "no product JSON captured"})}
                else:
                    u, st, tx = max(bodies, key=lambda b: len(b[2]))
                    url, res = u, {"status": st, "text": tx}
        except Exception as e:
            print(f"[{store}] {term!r}: error {e}")
            continue
        if looks_like_challenge(res["status"], res["text"]) or res["text"].lstrip()[:1] == "<":
            record_block(store, url, res["status"], "Challenge or non-JSON response in local browser. Stopped.")
            print(f"[{store}] blocked at {term!r} (status {res['status']}). Stopping this store.")
            stats["blocked"] = True
            break
        save_raw(store, key, url, method, body, res["status"], res["text"], user_agent=ua)
        stats["fetched"] += 1
        print(f"[{store}] {term!r}: {res['status']}")
        wait = INTERVAL[store] - (time.monotonic() - t0)
        if wait > 0:
            time.sleep(wait)
    page.close()
    return stats


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--stores", default="woolworths,coles,aldi,harrisfarm")
    ap.add_argument("--limit", type=int, default=0, help="only the first N ingredients (trial run)")
    ap.add_argument("--chrome", action="store_true", help="use your installed Google Chrome")
    ap.add_argument("--profile", default=str(Path.home() / ".mmck-browser"),
                    help="browser profile folder (kept, so store choice and cookies persist)")
    args = ap.parse_args()

    from playwright.sync_api import sync_playwright

    terms = sorted({i["search"] for i in load_ingredients().values()})
    if args.limit:
        terms = terms[: args.limit]
    with sync_playwright() as p:
        ctx = p.chromium.launch_persistent_context(
            args.profile, headless=False, channel="chrome" if args.chrome else None, locale="en-AU")
        ua = ctx.new_page().evaluate("() => navigator.userAgent")
        summary = {}
        for store in args.stores.split(","):
            summary[store] = run_store(ctx, store.strip(), terms, ua)
        ctx.close()
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
