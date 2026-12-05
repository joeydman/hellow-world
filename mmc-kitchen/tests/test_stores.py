"""Store parser tests.

The payloads below are SYNTHETIC, hand-written to the field names in the brief and the stores'
public JSON shapes. Replace with pinned real responses after the first local run.
"""
import json

from mmck.sources import stores
from mmck.units import agrees, per_kg

WOOLIES = json.dumps({"Products": [{"Products": [
    {"Stockcode": 1, "DisplayName": "Woolworths RSPCA Chicken Breast Fillets 1kg", "Price": 11.0,
     "WasPrice": 13.0, "CupString": "$11.00 / 1KG", "PackageSize": "1kg", "IsAvailable": True,
     "UrlFriendlyName": "chicken"},
    {"Stockcode": 2, "DisplayName": "Chicken Breast Fillets Small Pack 500g", "Price": 7.5,
     "WasPrice": 7.5, "CupString": "$1.50 / 100G", "PackageSize": "500g", "IsAvailable": True},
    {"Stockcode": 3, "DisplayName": "Chicken Breast Schnitzel 400g", "Price": 9.0,
     "WasPrice": 9.0, "CupString": "$2.25 / 100G", "PackageSize": "400g", "IsAvailable": False},
]}]})

COLES = json.dumps({"pageProps": {"searchResults": {"results": [
    {"_type": "PRODUCT", "id": 99, "brand": "Coles", "name": "Lean Beef Mince 5 Star", "size": "500g",
     "pricing": {"now": 8.0, "was": 0, "comparable": "$16.00 per 1kg"}},
    {"_type": "SINGLE_TILE", "id": 5},
]}}})

HARRIS = json.dumps({"resources": {"results": {"products": [
    {"id": 7, "title": "Free Range Eggs | 12 pack 700g", "price": "8.99", "compare_at_price_max": "0.00",
     "url": "/products/eggs?_pos=1", "available": True},
    {"id": 8, "title": "Brown Onions | per kg", "price": "3.49", "compare_at_price_max": "0.00",
     "url": "/products/onions", "available": True},
]}}})


def test_woolworths_regular_price_and_special():
    offers = stores.parse_woolworths(WOOLIES)
    assert [o["sku"] for o in offers] == ["1", "2"]          # unavailable item dropped
    a = offers[0]
    assert a["on_special"] and a["regular_price"] == 13.0 and a["price"] == 11.0
    assert a["per_kg"] == 13.0                               # long-run costing uses the was price
    assert agrees(per_kg(a["cup_basis_price"], a["pack_g"]), a["cup_per_kg"])


def test_coles_parse_skips_non_products():
    offers = stores.parse_coles(COLES)
    assert len(offers) == 1 and offers[0]["per_kg"] == 16.0 and not offers[0]["on_special"]


def test_harrisfarm_pack_and_per_kg_items():
    eggs, onions = stores.parse_harrisfarm(HARRIS)
    assert eggs["pack_g"] == 700 and eggs["url"].endswith("/products/eggs")
    assert onions["per_kg"] == 3.49 and onions["per_kg_source"] == "store per-kg price"


def test_choose_prefers_name_match_then_lowest_per_kg():
    offers = stores.parse_woolworths(WOOLIES)
    best, cands = stores.choose("chicken breast fillets", offers)
    assert best["sku"] == "1" and len(cands) == 2 and best["match"] == "name"


def test_prices_build_end_to_end_on_synthetic_raw(tmp_path):
    from mmck import prices
    from mmck.fetch import save_raw
    from mmck.ingredients import load
    term = load()["chicken_breast"]["search"]
    save_raw("woolworths", prices.request_key("woolworths", term), stores.WOOLWORTHS_SEARCH, "POST",
             stores.woolworths_body(term), 200, WOOLIES, raw_root=tmp_path)
    snap = prices.build(raw_root=tmp_path)
    ww = snap["stores"]["woolworths"]
    assert ww["status"] == "ok"
    pref = ww["items"]["chicken_breast"]["preferred"]
    assert pref["sku"] == "1" and pref["regular_price"] == 13.0 and pref["confidence"] == "checked"
    assert "chicken_thigh" in ww["missing"]
    assert snap["stores"]["coles"]["status"] == "no_data"
    assert prices.cup_mismatches(snap) == []
