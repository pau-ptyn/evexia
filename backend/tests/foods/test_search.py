import pytest

from app.foods import embed, service
from app.foods.seed import seed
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
    "lechon", "fried lumpia", "tilapia (pan-seared)", "fried chicken (pork adobo)", "chocolate rice adobo", "fried", "pork with rice and egg", "sinigang na manok",
])
def test_unclear_names_ask(foods, query):
    m = service.match(foods, query, [])
    assert m.weak
    assert len(m.choices) <= 5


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
