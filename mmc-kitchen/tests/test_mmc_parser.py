from mmck.sources import mmc
from conftest import load_fixture


def test_menu_has_172_listings_and_117_singles(menu_html):
    listings = mmc.parse_menu(menu_html)
    assert len(listings) == 172
    singles = [l for l in listings if not l["has_sub_products"]]
    bundles = [l for l in listings if l["has_sub_products"]]
    assert len(singles) == 117
    assert len(bundles) == 55


def test_listings_have_prices_and_unique_skus(menu_html):
    listings = mmc.parse_menu(menu_html)
    assert len({l["sku"] for l in listings}) == len(listings)
    assert all(l["net_price"] > 0 and l["gross_price"] >= l["net_price"] for l in listings)


def test_bundle_sub_products_have_quantities(menu_html):
    bundles = [l for l in mmc.parse_menu(menu_html) if l["has_sub_products"]]
    assert all(b["sub_products"] and all(s["qty"] for s in b["sub_products"]) for b in bundles)


def test_two_serve_pie_page():
    p = mmc.parse_product_page(load_fixture("mmc/product-MPI001.json.gz"))
    assert p["sku"] == "MPI001"
    assert p["servings_per_package"] == 2
    assert p["serving_size_g"] == 230
    ps = p["panel_per_serve"]
    assert ps["protein_g"] == 35 and ps["sodium_mg"] == 1110 and ps["sat_fat_g"] == 11.6
    assert p["ingredients"][0] == {"name": "Australian Beef", "pct": 34.0, "detail": "(34%)",
                                   "raw": "Australian Beef (34%)"}


def test_ingredients_behind_rsc_reference_are_resolved():
    """BE031 stores its ingredient HTML in a separate RSC text row ("$1e"). v1 missed it."""
    p = mmc.parse_product_page(load_fixture("mmc/product-BE031.json.gz"))
    assert not p["ingredients_html"].startswith("$")
    names = [i["name"] for i in p["ingredients"]]
    assert names[:3] == ["Vegetables", "Beef Ravioli", "Beef Mince"]
    assert p["ingredients"][0]["pct"] == 32.0


def test_split_top_level_respects_brackets():
    assert mmc.split_top_level("A (x, y), B [c, d], C") == ["A (x, y)", "B [c, d]", "C"]
