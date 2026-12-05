"""Polite, cached HTTP fetching.

Rules (see PLAN.md section 2):
- raw responses saved under data/raw/<source>/<YYYY-MM-DD>/
- never refetch the same request within 24 h
- at most 1 request per second per host
- honest User-Agent, no header spoofing
- stop for a host on any bot challenge and record it in data/blocked.json
"""
from __future__ import annotations

import datetime as dt
import gzip
import hashlib
import json
import re
import time
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlparse

import httpx

USER_AGENT = "MMCKitchen/0.1 (personal, non-commercial meal-planning tool)"
ROOT = Path(__file__).resolve().parents[3]
DATA = ROOT / "data"
RAW = DATA / "raw"
BLOCKED_FILE = DATA / "blocked.json"
MAX_AGE_S = 24 * 3600

CHALLENGE_PATTERNS = [
    r"captcha", r"cf-challenge", r"challenge-platform", r"_Incapsula_Resource",
    r"Pardon Our Interruption", r"Access Denied</title>", r"akamai.*bot",
    r"Please verify you are a human", r"px-captcha", r"Request unsuccessful\. Incapsula",
]
_challenge_re = re.compile("|".join(CHALLENGE_PATTERNS), re.I)


class BlockedError(RuntimeError):
    """Raised when a site serves a bot challenge. Never retried or bypassed."""


def looks_like_challenge(status: int, text: str) -> bool:
    if status in (403, 429):
        return True
    if status == 200:
        # Real pages are large and may mention "captcha" deep in scripts. Challenge pages are small.
        return len(text) < 20000 and bool(_challenge_re.search(text))
    return bool(_challenge_re.search(text[:20000]))


def _load_blocked() -> dict:
    if BLOCKED_FILE.exists():
        return json.loads(BLOCKED_FILE.read_text())
    return {}


def record_block(source: str, url: str, status: int, note: str) -> None:
    blocked = _load_blocked()
    blocked[source] = {
        "url": url, "status": status, "note": note,
        "at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
    }
    BLOCKED_FILE.parent.mkdir(parents=True, exist_ok=True)
    BLOCKED_FILE.write_text(json.dumps(blocked, indent=2))


def is_blocked(source: str) -> bool:
    return source in _load_blocked()


@dataclass
class Fetched:
    url: str
    status: int
    text: str
    fetched_at: str
    path: Path
    from_cache: bool


def save_raw(source: str, key: str, url: str, method: str, body, status: int, text: str,
             user_agent: str = USER_AGENT, raw_root: Path = RAW) -> Path:
    now = dt.datetime.now(dt.timezone.utc)
    day_dir = raw_root / source / now.date().isoformat()
    day_dir.mkdir(parents=True, exist_ok=True)
    path = day_dir / f"{key}.json.gz"
    rec = {"url": url, "method": method, "body": body, "status": status,
           "fetched_at": now.isoformat(timespec="seconds"), "user_agent": user_agent, "text": text}
    path.write_bytes(gzip.compress(json.dumps(rec).encode()))
    return path


def read_raw(path: Path) -> dict:
    return json.loads(gzip.decompress(path.read_bytes()))


def latest_raw_dir(source: str, raw_root: Path = RAW) -> Path | None:
    base = raw_root / source
    dirs = sorted(d for d in base.glob("????-??-??") if d.is_dir()) if base.exists() else []
    return dirs[-1] if dirs else None


class Fetcher:
    def __init__(self, source: str, min_interval: float = 1.0, raw_root: Path = RAW,
                 client: httpx.Client | None = None, now=time.time):
        self.source = source
        self.min_interval = max(1.0, min_interval)
        self.raw_root = raw_root
        self._now = now
        self._last: dict[str, float] = {}
        self.client = client or httpx.Client(
            headers={"User-Agent": USER_AGENT, "Accept-Language": "en-AU"},
            timeout=30, follow_redirects=True,
        )

    @staticmethod
    def key(method: str, url: str, body: dict | None) -> str:
        h = hashlib.sha256(f"{method} {url} {json.dumps(body, sort_keys=True) if body else ''}".encode())
        return h.hexdigest()[:20]

    def _find_cached(self, k: str) -> Path | None:
        base = self.raw_root / self.source
        if not base.exists():
            return None
        hits = sorted(base.glob(f"*/{k}.json.gz"), key=lambda p: p.stat().st_mtime, reverse=True)
        if hits and self._now() - hits[0].stat().st_mtime < MAX_AGE_S:
            return hits[0]
        return None

    def _throttle(self, host: str) -> None:
        last = self._last.get(host)
        if last is not None:
            wait = self.min_interval - (time.monotonic() - last)
            if wait > 0:
                time.sleep(wait)
        self._last[host] = time.monotonic()

    def get(self, url: str, method: str = "GET", body: dict | None = None,
            headers: dict | None = None, force: bool = False) -> Fetched:
        if is_blocked(self.source):
            raise BlockedError(f"{self.source} is recorded as blocked; not fetching {url}")
        k = self.key(method, url, body)
        cached = None if force else self._find_cached(k)
        if cached:
            rec = json.loads(gzip.decompress(cached.read_bytes()))
            return Fetched(url, rec["status"], rec["text"], rec["fetched_at"], cached, True)

        self._throttle(urlparse(url).netloc)
        resp = self.client.request(method, url, json=body, headers=headers)
        text = resp.text
        now = dt.datetime.now(dt.timezone.utc)
        if looks_like_challenge(resp.status_code, text):
            record_block(self.source, url, resp.status_code,
                         "Bot challenge or refusal. Stopped. Needs manual export or another source.")
            raise BlockedError(f"{self.source}: challenge or refusal ({resp.status_code}) at {url}")
        resp.raise_for_status()
        path = save_raw(self.source, k, url, method, body, resp.status_code, text, raw_root=self.raw_root)
        return Fetched(url, resp.status_code, text, now.isoformat(timespec="seconds"), path, False)


    def download(self, url: str, name: str | None = None) -> Path:
        """Download a binary file once. Any copy younger than 24 h (or any copy at all for
        versioned release files, when keep=True) is reused."""
        if is_blocked(self.source):
            raise BlockedError(f"{self.source} is recorded as blocked; not fetching {url}")
        name = name or url.rsplit("/", 1)[-1].replace("%20", "_")
        base = self.raw_root / self.source
        existing = sorted(base.glob(f"*/{name}"), key=lambda p: p.stat().st_mtime, reverse=True) if base.exists() else []
        if existing and self._now() - existing[0].stat().st_mtime < MAX_AGE_S:
            return existing[0]
        self._throttle(urlparse(url).netloc)
        resp = self.client.get(url)
        if looks_like_challenge(resp.status_code, resp.text if "text" in resp.headers.get("content-type", "") else ""):
            record_block(self.source, url, resp.status_code, "Bot challenge or refusal on download. Stopped.")
            raise BlockedError(f"{self.source}: challenge or refusal ({resp.status_code}) at {url}")
        resp.raise_for_status()
        day_dir = base / dt.date.today().isoformat()
        day_dir.mkdir(parents=True, exist_ok=True)
        path = day_dir / name
        path.write_bytes(resp.content)
        (day_dir / f"{name}.meta.json").write_text(json.dumps({
            "url": url, "fetched_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
            "bytes": len(resp.content), "user_agent": USER_AGENT}))
        return path
