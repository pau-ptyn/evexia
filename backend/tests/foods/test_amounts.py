import pytest

from app.foods import amounts, service
from app.foods.seed import read_foods, seed
from app.models import Food


@pytest.fixture(scope="module")
def index():
    return service.Index([(i, f["name"], f["aliases"]) for i, f in enumerate(read_foods())])


def found(index, text):
    foods = read_foods()
    return {foods[i]["slug"]: a for i, a in amounts.find(text, index.known).items()}


@pytest.mark.parametrize("text, slug, count, unit", [
    ("1 cup kanin", "white-rice", 1, "cup"), ("isang tasang kanin", "white-rice", 1, "cup"),
    ("kanin isang tasa", "white-rice", 1, "cup"), ("half cup rice", "white-rice", 0.5, "cup"),
    ("1.5 cups rice", "white-rice", 1.5, "cup"), ("1 1/2 cups rice", "white-rice", 1.5, "cup"),
    ("1½ cups rice", "white-rice", 1.5, "cup"), ("½ cup rice", "white-rice", 0.5, "cup"),
    ("1 and 1/2 cups rice", "white-rice", 1.5, "cup"), ("one and a half cups of rice", "white-rice", 1.5, "cup"),
    ("isa't kalahating tasa ng kanin", "white-rice", 1.5, "cup"),
    ("isang tasa at kalahati ng kanin", "white-rice", 1.5, "cup"),
    ("a cup of rice", "white-rice", 1, "cup"), ("turon 2 piraso", "turon", 2, "piece"),
    ("2pcs turon", "turon", 2, "piece"), ("tortang talong isa", "tortang-talong", 1, None),
    ("limang pandesal", "pandesal", 5, None), ("ketchup (1 tbsp)", "ketchup", 1, "tablespoon"),
    ("dalawang kutsarang asukal", "white-sugar", 2, "tablespoon"),
    ("isang kutsaritang asukal", "white-sugar", 1, "teaspoon"),
    ("isang mangkok na champorado", "champorado", 1, "bowl"), ("3 in 1 coffee 2 cups", "3-in-1-coffee", 2, "cup"),
    ("kumain ako ng 3 turon", "turon", 3, None),
])
def test_count_and_unit(index, text, slug, count, unit):
    [a] = found(index, text)[slug]
    assert (a.count, a.unit, a.grams) == (count, unit, None)


@pytest.mark.parametrize("text, slug, grams", [
    ("150g chicken adobo", "chicken-adobo", 150), ("chicken adobo 150 grams", "chicken-adobo", 150),
    ("1/4 kilo lechon kawali", "lechon-kawali", 250), ("1,200 g watermelon", "watermelon", 1200),
])
def test_typed_grams(index, text, slug, grams):
    assert [a.grams for a in found(index, text)[slug]] == [grams]


@pytest.mark.parametrize("text", [
    "2-3 pcs turon", "2 to 3 turon", "dalawa o tatlong turon", "tatlo apat na turon", "2 pcs 100g turon", "turon",
    "3 in 1 coffee", "330 ml coke", "2 mystery stew", "1 cup chicken", "", "123",
])
def test_unsure_amounts_are_left_out(index, text):
    assert found(index, text) == {}


def test_each_food_gets_its_own_amount(index):
    got = found(index, "2 cups kanin at tokwa't baboy, 3 turon with 1 glass of coke")
    assert {k: (a.count, a.unit) for k, [a] in got.items()} == {
        "white-rice": (2, "cup"), "turon": (3, None), "cola": (1, "glass")}


def of(slug):
    f = next(f for f in read_foods() if f["slug"] == slug)
    return f["portions"], [f["name"], *f["aliases"]]


@pytest.mark.parametrize("slug, count, unit, size, grams", [
    ("white-rice", 2, "cup", None, 316), ("okra-boiled", 10, "piece", None, 110),
    ("cheeseburger", 1, None, None, 115), ("fried-egg", 2, None, None, 110), ("banana", 1, None, None, 118),
    ("pandesal", 2, None, "small", 60), ("pandesal", 2, None, "large", 100), ("cola", 1, "can", None, 330),
    ("instant-pancit-canton", 1, "pack", None, 130), ("chicken-breast-no-skin", 1, None, None, 135),
    ("pork-barbecue", 3, "stick", None, 150), ("pork-barbecue", 3, None, None, 150),
])
def test_portion(slug, count, unit, size, grams):
    assert amounts.portion(amounts.Amount(count, unit, size), *of(slug))[0] == pytest.approx(grams)


@pytest.mark.parametrize("slug, unit, size", [
    ("sardines-in-tomato-sauce", "can", None),  # a small can is 110 g and a large one 370 g
    ("white-rice", None, None), ("turon", "bowl", None), ("white-rice", "platito", None), ("cola", "glass", "large"),
])
def test_portion_unknown(slug, unit, size):
    assert amounts.portion(amounts.Amount(1, unit, size), *of(slug))[0] is None


def test_portion_with_several_sizes_gives_the_span():
    assert amounts.portion(amounts.Amount(2, "can"), *of("sardines-in-tomato-sauce")) == (None, (220, 740))


def test_known_foods_from_the_database(db):
    seed(db, vectors=None)
    assert service.known(db, "kanin").slug == "white-rice"
    assert service.known(db, "chicken") is None
    assert service.known(db, "Liempo (fried egg)") is None
    assert isinstance(service.known(db, "c2"), Food)
