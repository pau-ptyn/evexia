import json
from collections import Counter

import pytest

from app.foods.seed import DATA
from app.foods.text import key

FOODS = json.loads((DATA / "foods.json").read_text(encoding="utf-8"))["foods"]
RECIPES = [f for f in FOODS if f["source"] == "recipe"]
VALUES = ("kcal", "protein", "carbs", "fat")


def test_enough_foods():
    assert len(FOODS) - len(RECIPES) >= 330
    assert len(RECIPES) >= 40


@pytest.mark.parametrize("f", RECIPES, ids=lambda f: f["slug"])
def test_recipe_is_the_sum_of_its_ingredients(f):
    r = f["recipe"]
    for v in VALUES:
        total = sum(i["grams"] * i[v] / 100 for i in r["ingredients"])
        assert f[v] == pytest.approx(total / r["cooked_grams"] * 100, abs=0.06)
    # Cooking can only lose water here: nothing may weigh more than what went in.
    assert r["cooked_grams"] <= sum(i["grams"] for i in r["ingredients"])
    # Protein, carbs and fat do not evaporate.
    assert sum(f[v] for v in VALUES[1:]) <= 100
    assert r["note"]


@pytest.mark.parametrize("f", FOODS, ids=lambda f: f["slug"])
def test_values_make_sense(f):
    assert all(f[v] >= 0 for v in VALUES)
    assert f["kcal"] <= 905
    parts = 4 * f["protein"] + 4 * f["carbs"] + 9 * f["fat"]
    if abs(f["kcal"] - parts) > 0.2 * max(f["kcal"], parts):
        assert f.get("kcal_note"), f"{f['kcal']} kcal, but its parts give {parts:.0f}"
    assert f["source_label"] == {"usda": "USDA", "recipe": "Our recipe, estimated"}[f["source"]]
    assert f["source_id"]
    assert f["portions"]
    assert all(p["label"] and 0 < p["grams"] < 3000 for p in f["portions"])


@pytest.mark.parametrize("f", FOODS, ids=lambda f: f["slug"])
def test_portions_are_clear(f):
    labels = [p["label"] for p in f["portions"]]
    assert len(labels) == len(set(labels))
    # The first one is filled in when the food is chosen by hand.
    first = f["portions"][0]
    assert "fl oz" not in first["label"] and "large/king" not in first["label"] and "sharing" not in first["label"]
    assert first["grams"] * f["kcal"] / 100 <= 830


def test_slugs_names_and_aliases_are_not_shared():
    assert max(Counter(f["slug"] for f in FOODS).values()) == 1
    owners = {}
    for f in FOODS:
        for name in {f["name"], *f["aliases"]}:
            owners.setdefault(key(name), set()).add(f["slug"])
    assert {k: v for k, v in owners.items() if len(v) > 1} == {}
    assert "" not in owners


@pytest.mark.parametrize("slug,meats", [
    ("chicken-inasal", ["2705984"]), ("chicken-barbecue", ["171450"]), ("chicken-sisig", ["171450"]),
    ("pork-barbecue", ["167851", "2705901"]), ("isaw", ["167856"]), ("lechon-baboy", ["2705901", "168223"]),
])
def test_grilled_dishes_stay_close_to_their_cooked_meat(slug, meats):
    """Fat drips off on the grill, so these start from USDA cooked meat and only add what stays on it."""
    food = next(f for f in FOODS if f["slug"] == slug)
    used = [i for i in food["recipe"]["ingredients"] if i["usda_id"] in meats]
    assert {i["usda_id"] for i in used} == set(meats)
    meat = sum(i["grams"] * i["kcal"] for i in used) / sum(i["grams"] for i in used)
    assert food["kcal"] == pytest.approx(meat, rel=0.2)
    raw = [i["name"] for i in food["recipe"]["ingredients"]
           if i["name"].startswith(("Chicken", "Pork", "Beef")) and i["name"].endswith("raw")]
    assert raw == []
