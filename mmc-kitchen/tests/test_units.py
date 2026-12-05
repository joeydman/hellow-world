import pytest

from mmck.units import agrees, pack_grams, parse_cup, per_kg


@pytest.mark.parametrize("text,g", [
    ("500g", 500), ("1kg", 1000), ("2L", 2000), ("375ml", 375), ("4 x 125g", 500),
    ("1.5 kg", 1500), ("12 pack", None), ("", None), (None, None), ("Approx. 600g", 600),
])
def test_pack_grams(text, g):
    assert pack_grams(text) == g


@pytest.mark.parametrize("cup,v", [
    ("$1.20 / 100G", 12.0), ("$12.00 / 1KG", 12.0), ("$3.10 / 1L", 3.10), ("$0.85 / 100ML", 8.5),
    ("$1.50 per 100g", 15.0), ("$0.50 / 1EA", None), (None, None),
])
def test_parse_cup(cup, v):
    assert parse_cup(cup) == v


def test_per_kg_and_agreement():
    assert per_kg(6.0, 500) == 12.0
    assert agrees(12.0, 12.2)        # 1.6% apart
    assert not agrees(12.0, 12.5)    # 4% apart
    assert not agrees(None, 1.0)
