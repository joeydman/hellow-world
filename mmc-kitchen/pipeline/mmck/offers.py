"""Re-verify MMC offers at runtime against their source pages."""
from __future__ import annotations

import datetime as dt
from pathlib import Path

import yaml

from .fetch import DATA, BlockedError, Fetcher

OFFERS_FILE = DATA / "reviewed" / "offers.yaml"


def load_offers(path: Path = OFFERS_FILE) -> list[dict]:
    return yaml.safe_load(path.read_text())["offers"]


def normalise(text: str) -> str:
    return " ".join(text.replace('\\"', '"').split()).lower()


def verify_offers(fetcher: Fetcher, offers: list[dict] | None = None) -> list[dict]:
    """Return offers with a runtime `check` block: found | missing | not_checkable | error."""
    offers = offers or load_offers()
    out = []
    today = dt.date.today().isoformat()
    for o in offers:
        o = dict(o)
        text = o.get("check_text")
        if not text or not o.get("source_url") or "mymusclechef.com" not in o["source_url"]:
            o["check"] = {"result": "not_checkable", "on": today}
        else:
            try:
                page = fetcher.get(o["source_url"]).text
                found = normalise(text) in normalise(page)
                o["check"] = {"result": "found" if found else "missing", "on": today}
                if not found and o.get("status") == "verified":
                    o["status"] = "changed"
            except BlockedError as e:
                o["check"] = {"result": "error", "on": today, "error": str(e)}
        out.append(o)
    return out
