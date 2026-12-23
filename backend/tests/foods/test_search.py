import pytest

from app.foods import embed, service
from app.foods.seed import seed
from app.foods.text import words
from app.models import Food


@pytest.fixture
def foods(db, monkeypatch):
    monkeypatch.setattr(embed, "embed_query", lambda text: None)
    seed(db, vectors=None)
    return db


@pytest.mark.parametrize("query,slug", [
    ("kanin", "white-rice"), ("1 cup rice", "white-rice"), ("steamed white rice", "white-rice"),
    ("itlog na prito", "fried-egg"), ("pritong itlog", "fried-egg"), ("nilagang itlog", "boiled-egg"),
    ("adobong manok", "chicken-adobo"), ("Adobo na manok", "chicken-adobo"), ("chicken adobo", "chicken-adobo"),
    ("adobong baboy", "pork-adobo"), ("sinigang na baboy", "sinigang-na-baboy"),
    ("pork sinigang", "sinigang-na-baboy"), ("sinigang na hipon", "sinigang-na-hipon"),
    ("tinola", "tinolang-manok"), ("monggo", "ginisang-munggo"), ("ginisang munggo", "ginisang-munggo"),
    ("pansit bihon", "pancit-bihon"), ("lumpiang shanghai", "lumpiang-shanghai"),
    ("KARE-KARE", "kare-kare"), ("halo halo", "halo-halo"), ("caldereta", "kalderetang-baka"),
    ("beef caldereta", "kalderetang-baka"), ("saging", "banana"), ("pandesal", "pandesal"),
    ("tapsilog", "tapsilog"), ("Coke", "cola"), ("pan de sal", "pandesal"), ("chicken inasal", "chicken-inasal"),
    ("Liempo (grilled pork belly)", "pork-belly-cooked"), ("milk chocolate", "milk-chocolate"),
    ("chocolate milk", "chocolate-milk"), ("2 pcs hotdog", "hot-dog"), ("sunny side up eggs", "fried-egg"),
    ("dalawang itlog na prito", "fried-egg"), ("isang tasang kanin", "white-rice"),
    ("bagoong", "bagoong-alamang"), ("bagoong alamang", "bagoong-alamang"),
    ("sauteed shrimp paste", "bagoong-alamang"), ("ginisang bagoong", "bagoong-alamang"),
    ("brussels sprouts", "brussels-sprouts-cooked"), ("zucchini", "zucchini-cooked"),
    ("cooked zucchini", "zucchini-cooked"), ("quinoa", "quinoa-cooked"), ("buckwheat", "buckwheat-cooked"),
    ("green salad", "green-salad-no-dressing"), ("caesar salad", "caesar-salad"),
    ("cherry tomatoes", "cherry-tomatoes"), ("cherry tomato", "cherry-tomatoes"),
    ("roasted potatoes", "roasted-potatoes"), ("kutsinta", "kutsinta"), ("longganisa", "longganisa"),
    ("chicken longganisa", "chicken-longganisa"), ("vigan longganisa", "longganisa"),
    ("cocktail sausage", "cocktail-sausage"), ("cocktail sausages", "cocktail-sausage"),
    ("small sausages", "cocktail-sausage"), ("fruit cocktail", "fruit-cocktail"),
    ("sinigang na manok", "sinigang-na-manok"), ("ginataang manok", "ginataang-manok"),
    ("adobong atay", "adobong-atay-at-balunbalunan"), ("goto", "goto"), ("dinengdeng", "dinengdeng"),
    ("pancit habhab", "pancit-habhab"), ("pancit molo", "pancit-molo"), ("bangus sisig", "bangus-sisig"),
    ("beef salpicao", "beef-salpicao"), ("isaw", "isaw"), ("kikiam", "kikiam"), ("egg pie", "egg-pie"),
    ("pichi-pichi", "pichi-pichi"), ("mango with bagoong", "green-mango-with-bagoong"),
    ("c2", "bottled-iced-tea"), ("C2", "bottled-iced-tea"), ("bigas", "white-rice-uncooked"),
    ("uncooked rice", "white-rice-uncooked"), ("limang pandesal", "pandesal"), ("anim na turon", "turon"),
    ("sampung siomai", "pork-siomai"), ("isang kutsaritang asukal", "white-sugar"),
    ("isang platitong pancit bihon", "pancit-bihon"), ("coffee w/ milk", "coffee-with-milk-and-sugar"),
    ("1 cup kape with gatas", "coffee-with-milk-and-sugar"), ("chicken fried rice", "chicken-fried-rice"),
    ("porksilog", "porksilog"), ("chicksilog", "chicksilog"), ("tuyosilog", "tuyosilog"),
])
def test_everyday_names_are_sure(foods, query, slug):
    m = service.match(foods, query, [])
    assert m.food and m.food.slug == slug
    assert not m.weak


@pytest.mark.parametrize("query,slug", [
    ("chiken adobo", "chicken-adobo"), ("sinigang na babuy", "sinigang-na-baboy"),
    ("adobong manok na masarap ni lola", "chicken-adobo"), ("tortang talomg", "tortang-talong"),
    ("lumpiang shanghay", "lumpiang-shanghai"), ("pinakbit", "pinakbet"),
])
def test_typing_mistakes_and_extra_words(foods, query, slug):
    assert service.match(foods, query, []).food.slug == slug


@pytest.mark.parametrize("query", [
    "chicken", "manok", "baboy", "isda", "adobo", "soup", "gulay", "sinigang na kambing",
    "adobong kangaroo", "chicken curry pizza", "mystery meat", "beef stew with coconut", "gata",
    "lechon", "fried lumpia", "tilapia (pan-seared)", "fried chicken (pork adobo)", "chocolate rice adobo", "fried", "pork with rice and egg", "sausage",
    "coffee", "kape", "fried chicken with rice", "rice with fried chicken", "fried chicken and rice",
    "fried chicken at kanin", "fried chicken w/ rice",
])
def test_unclear_names_ask(foods, query):
    m = service.match(foods, query, [])
    assert m.weak
    assert len(m.choices) <= 5


@pytest.mark.parametrize("query", ["cocktail sausage", "cocktail sausages", "sausage cocktail", "pan-fried cocktail sausage"])
def test_cocktail_sausage_is_not_fruit_cocktail(foods, query):
    m = service.match(foods, query, [])
    assert m.food.slug == "cocktail-sausage"
    assert service.search(foods, query)[0].slug == "cocktail-sausage"


@pytest.mark.parametrize("query", ["zucchini", "sliced zucchini", "zuchini", "grilled zucchini"])
def test_zucchini_is_not_chicken(foods, query):
    m = service.match(foods, query, [])
    assert m.food.slug == "zucchini-cooked"
    assert not [f.slug for f in m.choices if "chicken" in f.slug]


@pytest.mark.parametrize("query", ["asdfgh", "qwerty zxcv", "", "   ", "!!!", "123", "xx"])
def test_nonsense_finds_nothing(foods, query):
    m = service.match(foods, query, [])
    assert (m.food, m.weak, m.choices) == (None, True, [])


def test_other_names_become_choices_but_do_not_make_it_sure(foods):
    m = service.match(foods, "asdfgh", ["bicol express", "laing"])
    assert m.weak
    assert {"bicol-express", "laing"} <= {f.slug for f in m.choices}
    m = service.match(foods, "beef tapa", ["pork tocino"])
    assert m.food.slug == "beef-tapa"
    assert not m.weak
    assert "pork-tocino" in {f.slug for f in m.choices}


@pytest.mark.parametrize("query", ["ginisang dilis", "sauteed kangaroo", "fried dragonfruit", "ginisang talaba"])
def test_the_way_of_cooking_alone_is_not_a_match(foods, query):
    """Every suggestion shares a word that names the food, not only how it is cooked."""
    food = words(query) - service.METHODS
    for f in service.match(foods, query, []).choices:
        assert any(food & words(n) for n in (f.name, *f.aliases)), f.slug


def test_the_way_of_cooking_alone_still_gives_choices(foods):
    assert service.match(foods, "fried", []).choices
    assert service.search(foods, "sauteed")


def test_other_names_also_offer_the_dish_with_another_meat(foods):
    m = service.match(foods, "mechado", ["beef caldereta"])
    slugs = [f.slug for f in m.choices]
    assert slugs[:2] == ["mechado", "kalderetang-baka"]
    assert {"kalderetang-kambing", "kalderetang-manok"} & set(slugs)
    assert len(slugs) <= 5


def test_similar_words_are_not_typing_mistakes(foods):
    """mani (peanuts) and mami (noodle soup) differ by one letter."""
    assert service.match(foods, "mani", []).food.slug == "roasted-peanuts"
    assert service.match(foods, "mami", []).food.slug == "beef-mami"


def test_embeddings_suggest_but_are_never_sure(foods, monkeypatch):
    target = foods.query(Food).filter_by(slug="laing").one()
    target.embedding = [1.0] + [0.0] * 767
    foods.commit()
    monkeypatch.setattr(embed, "embed_query", lambda text: [1.0] + [0.0] * 767)
    m = service.match(foods, "zzkjq wwxv", [])
    assert m.food.slug == "laing"
    assert m.weak


def test_far_embeddings_are_ignored(foods, monkeypatch):
    target = foods.query(Food).filter_by(slug="laing").one()
    target.embedding = [1.0] + [0.0] * 767
    foods.commit()
    monkeypatch.setattr(embed, "embed_query", lambda text: [0.66, 0.7513] + [0.0] * 766)
    assert service.match(foods, "zzkjq wwxv", []).food is None


def test_sure_matches_do_not_call_the_embedding_service(foods, monkeypatch):
    def fail(text):
        raise AssertionError("called")

    monkeypatch.setattr(embed, "embed_query", fail)
    assert service.match(foods, "kanin", []).food.slug == "white-rice"


def test_short_names_can_be_searched(foods):
    assert service.search(foods, "c2")[0].slug == "bottled-iced-tea"


def test_cooked_rice_stays_the_first_rice(foods):
    assert service.search(foods, "rice")[0].slug == "white-rice"
    assert service.match(foods, "white rice", []).food.slug == "white-rice"


def test_manual_search_never_calls_the_embedding_service(foods, monkeypatch):
    def fail(text):
        raise AssertionError("called")

    monkeypatch.setattr(embed, "embed_query", fail)
    assert service.search(foods, "asdfgh") == []
    assert service.search(foods, "sinig")[0].slug.startswith("sinigang")


def test_index_follows_the_table(foods):
    assert service.search(foods, "zorbleberry") == []
    foods.add(Food(slug="z", name="Zorbleberry", source="usda", source_id="0", source_label="USDA",
                   kcal=1, protein=0, carbs=0, fat=0, aliases=[], portions=[]))
    foods.commit()
    assert [f.slug for f in service.search(foods, "zorbleberry")] == ["z"]


def test_nutrition_spread():
    f = Food(source="usda", kcal=200, protein=10, carbs=20, fat=5)
    n = service.nutrition(f, 100, 200)
    assert n.kcal == pytest.approx((190, 420))
    assert n.protein == pytest.approx((9.5, 21))
    f.source = "recipe"
    n = service.nutrition(f, 100, 100)
    assert n.kcal == pytest.approx((160, 240))
    assert n.carbs == pytest.approx((16, 24))
    assert n.fat == pytest.approx((4, 6))


def test_nutrition_adds_up():
    f = Food(source="usda", kcal=100, protein=0, carbs=0, fat=0)
    n = sum([service.nutrition(f, 100, 100)] * 2, service.Nutrition())
    assert n.kcal == pytest.approx((190, 210))


def test_search_while_typing(foods):
    assert service.search(foods, "pritong i")[0].slug.startswith("fried")
    assert "fried-fish" in [f.slug for f in service.search(foods, "pritong is")]
    assert service.search(foods, "chicken ad")[0].slug == "chicken-adobo"
