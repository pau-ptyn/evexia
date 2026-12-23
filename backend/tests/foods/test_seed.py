from sqlalchemy import func, select

from app.foods.seed import seed
from app.models import Food


def one(slug, name="A"):
    return dict(slug=slug, name=name, source="usda", source_id="1", source_label="USDA", kcal=1, protein=1,
                carbs=1, fat=1, mixed=False, aliases=["x"], portions=[{"label": "1 cup", "grams": 10}])


def test_seed_again_keeps_ids(db):
    seed(db, [one("a"), one("b")], None)
    ids = dict(db.execute(select(Food.slug, Food.id)).all())
    seed(db, [one("b"), one("a", "New name")], None)
    assert dict(db.execute(select(Food.slug, Food.id)).all()) == ids
    assert db.scalar(select(Food.name).where(Food.slug == "a")) == "New name"


def test_seed_removes_foods_that_left_the_file(db):
    seed(db, [one("a"), one("b")], None)
    seed(db, [one("a")], None)
    assert db.scalars(select(Food.slug)).all() == ["a"]


def test_seed_real_file(db):
    n = seed(db)
    assert db.scalar(select(func.count()).select_from(Food)) == n > 370


def test_old_vector_is_dropped_when_the_name_changes(db):
    from app.foods.embed import food_text

    a = one("a")
    seed(db, [a], {"a": (food_text(a), [1.0] + [0.0] * 767)})
    assert db.scalar(select(Food.embedding).where(Food.slug == "a")) is not None
    seed(db, [one("a", "Other")], {"a": (food_text(a), [1.0] + [0.0] * 767)})
    assert db.scalar(select(Food.embedding).where(Food.slug == "a")) is None
