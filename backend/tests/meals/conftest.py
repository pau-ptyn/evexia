from dataclasses import dataclass, field
from types import SimpleNamespace

import pytest

from app import clock
from app.ai.reader import ReadFood
from app.foods import amounts
from app.foods.text import plain
from app.meals import router, service
from app.models import Food


@dataclass
class Match:
    food: Food | None = None
    weak: bool = False
    choices: list = field(default_factory=list)


@dataclass
class Nutrition:
    kcal: tuple
    protein: tuple
    carbs: tuple
    fat: tuple


def nutrition(food, low, high):
    """A 10% spread, so the sums are easy to work out by hand."""
    def of(per_100g):
        return (per_100g * low / 100 * 0.9, per_100g * high / 100 * 1.1)

    return Nutrition(of(food.kcal), of(food.protein), of(food.carbs), of(food.fat))


class StubReader:
    """Gives `foods`, or raises it when it is an error. Keeps what it was given."""

    def __init__(self):
        self.foods, self.seen = [ReadFood("rice", [], 100, 150, 200)], []

    def read_photo(self, jpeg, hint):
        return self._give((jpeg, hint))

    def read_text(self, text):
        return self._give(text)

    def _give(self, what):
        self.seen.append(what)
        if isinstance(self.foods, Exception):
            raise self.foods
        return self.foods


@pytest.fixture
def table(db):
    """Food table: name to Food. Values are per 100 g."""
    def food(name, kcal, mixed=False):
        return Food(slug=f"test-{name}", name=name, source="usda", source_id="1", source_label="USDA",
                    kcal=kcal, protein=10, carbs=20, fat=5, mixed=mixed, portions=[{"label": "1 cup", "grams": 158}])

    foods = {f.name: f for f in (food("rice", 100), food("brown rice", 110), food("fried rice", 160),
                                 food("adobo", 200, mixed=True))}
    db.add_all(foods.values())
    db.commit()
    return foods


@pytest.fixture
def matches(table):
    """What match() answers for each name. Change it in a test."""
    return {name: Match(f, choices=[f]) for name, f in table.items()}


@pytest.fixture
def allowed(monkeypatch):
    access = SimpleNamespace(food_log=True)
    monkeypatch.setattr(service, "health", SimpleNamespace(access=lambda profile: access))
    return access


@pytest.fixture
def reader(app, monkeypatch, matches, allowed):
    def known(db, name):
        m = matches.get(name)
        return m.food if m and not m.weak else None

    def typed_amounts(db, text):
        def food_id(name):
            food = known(db, plain(name))
            return food and food.id

        return amounts.find(text, food_id)

    monkeypatch.setattr(service, "foods", SimpleNamespace(
        match=lambda db, name, others: matches.get(name, Match()), known=known, typed_amounts=typed_amounts, nutrition=nutrition, Nutrition=Nutrition))
    stub = StubReader()
    app.dependency_overrides[router.get_reader] = lambda: stub
    return stub


@pytest.fixture
def user(make_user, db):
    u = make_user()
    u.ai_consent_at = clock.now()
    db.commit()
    return u


@pytest.fixture
def me(sign_in, user, reader):
    return sign_in(user)
