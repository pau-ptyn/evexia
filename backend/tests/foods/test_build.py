import csv

import pytest

from app.foods import build


def table(folder, name, rows):
    folder.mkdir(parents=True, exist_ok=True)
    with open(folder / name, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, rows[0].keys())
        w.writeheader()
        w.writerows(rows)


@pytest.fixture
def usda(tmp_path):
    for sub, ids, nutrients in (("sr", ("1", "2"), ("1008", "1003", "1005", "1004")),
                                ("survey", ("3",), ("208", "203", "205", "204"))):
        d = tmp_path / "usda" / sub
        table(d, "food.csv", [dict(fdc_id=i, description=f"Food {i}") for i in ids])
        table(d, "food_nutrient.csv", [dict(fdc_id=i, nutrient_id=n, amount=a)
                                       for i in ids for n, a in zip(nutrients, (100, 5, 11, 4), strict=True)])
        table(d, "measure_unit.csv", [dict(id="1000", name="cup"), dict(id="9999", name="undetermined")])
        table(d, "food_portion.csv", [dict(fdc_id=ids[0], amount="1", measure_unit_id="1000", modifier="",
                                           portion_description="", gram_weight="150")])
    return tmp_path / "usda"


def write(folder, usda="", ingredients="", recipes=""):
    folder.mkdir(exist_ok=True)
    (folder / "usda.txt").write_text(usda, encoding="utf-8")
    (folder / "ingredients.txt").write_text(ingredients, encoding="utf-8")
    (folder / "recipes.txt").write_text(recipes, encoding="utf-8")
    return folder


def test_build(usda, tmp_path):
    lists = write(tmp_path / "l", "1 | Food 1 | Rice | kanin | 1 takal=200 |\n3 | Food 3 | Egg | | |\n",
                  "oil | 2 | Food 2\nwater | 0 |\n",
                  "Rice fry | sangag | 1 cup=100 | mixed | 100 | oil 50, water 100 | Water boils off.\n")
    rice, egg, fry = build.build(usda, lists)["foods"]
    assert (rice["slug"], rice["kcal"], rice["fat"], rice["source_id"]) == ("rice", 100, 4, "1")
    assert rice["portions"] == [{"label": "1 takal", "grams": 200}, {"label": "1 cup", "grams": 150}]
    assert egg["protein"] == 5
    assert (fry["kcal"], fry["mixed"], fry["source"]) == (50, True, "recipe")


def test_repeated_labels_and_drinks_with_ice_are_left_out():
    row = dict(measure_unit_id="9999", amount="", modifier="1")
    rows = [("1 fl oz (with ice)", 23), ("1 fl oz (no ice)", 31), ("1 fl oz (NFS)", 30), ("1 cup", 248)]
    theirs = [build._portion(row | dict(portion_description=d, gram_weight=g), {}) for d, g in rows]
    assert theirs[0] is None
    assert build._different(theirs, {"1 cup"}) == [{"label": "1 fl oz", "grams": 31}]


def test_wrong_id_stops_the_build(usda, tmp_path):
    with pytest.raises(SystemExit, match="Food 2"):
        build.build(usda, write(tmp_path / "l", "1 | Food 2 | Rice | | |\n"))
    with pytest.raises(SystemExit, match="999"):
        build.build(usda, write(tmp_path / "l", "999 | Food 2 | Rice | | |\n"))
