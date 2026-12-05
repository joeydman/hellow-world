from types import SimpleNamespace

from mmck.offers import verify_offers


class FakeFetcher:
    def __init__(self, text):
        self.text = text

    def get(self, url):
        return SimpleNamespace(text=self.text)


OFFER = {"id": "x", "label": "30% off", "status": "verified",
         "source_url": "https://www.mymusclechef.com/", "check_text": "30% off your first order"}


def test_offer_still_present_stays_verified():
    out = verify_offers(FakeFetcher("Black Friday: 30% OFF your  first order, 40%..."), [OFFER])
    assert out[0]["status"] == "verified" and out[0]["check"]["result"] == "found"


def test_offer_missing_is_flagged_changed():
    out = verify_offers(FakeFetcher("15% off your first order"), [OFFER])
    assert out[0]["status"] == "changed" and out[0]["check"]["result"] == "missing"


def test_non_mmc_offer_not_checked():
    out = verify_offers(FakeFetcher(""), [{**OFFER, "source_url": "https://www.woolworths.com.au/"}])
    assert out[0]["check"]["result"] == "not_checkable"
