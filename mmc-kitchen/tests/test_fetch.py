import time

import httpx
import pytest

from mmck import fetch


def _client(status=200, text="<html>" + "x" * 30000 + "</html>", calls=None):
    def handler(request):
        if calls is not None:
            calls.append(time.monotonic())
        return httpx.Response(status, text=text)
    return httpx.Client(transport=httpx.MockTransport(handler))


@pytest.fixture(autouse=True)
def isolated_blocklist(tmp_path, monkeypatch):
    monkeypatch.setattr(fetch, "BLOCKED_FILE", tmp_path / "blocked.json")


def test_cache_prevents_refetch_within_24h(tmp_path):
    calls = []
    f = fetch.Fetcher("t", raw_root=tmp_path, client=_client(calls=calls))
    a = f.get("https://example.test/a")
    b = f.get("https://example.test/a")
    assert len(calls) == 1 and not a.from_cache and b.from_cache


def test_cache_expires_after_24h(tmp_path):
    calls = []
    f = fetch.Fetcher("t", raw_root=tmp_path, client=_client(calls=calls))
    f.get("https://example.test/a")
    f._now = lambda: time.time() + 25 * 3600
    f.get("https://example.test/a")
    assert len(calls) == 2


def test_rate_limit_one_per_second(tmp_path):
    calls = []
    f = fetch.Fetcher("t", raw_root=tmp_path, client=_client(calls=calls), min_interval=0.1)
    f.get("https://example.test/1")
    f.get("https://example.test/2")
    assert calls[1] - calls[0] >= 0.95  # min_interval can never go below 1 s


def test_challenge_page_stops_and_records(tmp_path):
    f = fetch.Fetcher("shop", raw_root=tmp_path,
                      client=_client(text="<title>Pardon Our Interruption</title> captcha"))
    with pytest.raises(fetch.BlockedError):
        f.get("https://example.test/s")
    assert fetch.is_blocked("shop")
    with pytest.raises(fetch.BlockedError):  # no second attempt
        f.get("https://example.test/other")


def test_403_is_treated_as_block(tmp_path):
    f = fetch.Fetcher("shop2", raw_root=tmp_path, client=_client(status=403, text="denied"))
    with pytest.raises(fetch.BlockedError):
        f.get("https://example.test/s")


def test_large_real_page_mentioning_captcha_is_not_a_block():
    assert not fetch.looks_like_challenge(200, "recaptcha script " + "x" * 50000)


def test_user_agent_is_honest():
    assert "personal, non-commercial" in fetch.USER_AGENT
