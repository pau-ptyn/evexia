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


def test_slugs_names_and_aliases_are_not_shared():
    assert max(Counter(f["slug"] for f in FOODS).values()) == 1
    owners = {}
    for f in FOODS:
        for name in {f["name"], *f["aliases"]}:
            owners.setdefault(key(name), set()).add(f["slug"])
    assert {k: v for k, v in owners.items() if len(v) > 1} == {}
    assert "" not in owners
