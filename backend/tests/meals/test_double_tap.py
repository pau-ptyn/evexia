"""Real connections, because a double tap reaches the server as two requests at once."""
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from threading import Barrier
from types import SimpleNamespace

import pytest
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.meals import service
from app.models import Food, Meal, MealItem, User


@pytest.fixture
def saved_user_and_food(engine):
    with Session(engine, expire_on_commit=False) as s:
        user = User(email="doubletap@example.test", password_hash="x")
        food = Food(slug="test-double-tap", name="rice", source="usda", source_id="1", source_label="USDA",
                    kcal=100, protein=1, carbs=1, fat=1)
        s.add_all([user, food])
        s.commit()
    yield user, food
    with Session(engine) as s:
        s.execute(delete(User).where(User.id == user.id))
        s.execute(delete(Food).where(Food.id == food.id))
        s.commit()


def test_double_tap_saves_one_meal(engine, saved_user_and_food, monkeypatch):
    user, food = saved_user_and_food
    both_ready = Barrier(4)

    def nutrition(*_):
        return SimpleNamespace(kcal=(1, 2), protein=(1, 2), carbs=(1, 2), fat=(1, 2))

    find_foods = service._foods

    def wait_then_find(*a):
        both_ready.wait(10)  # every request has now seen that the meal is not saved yet
        return find_foods(*a)

    monkeypatch.setattr(service, "foods", SimpleNamespace(nutrition=nutrition))
    monkeypatch.setattr(service, "_foods", wait_then_find)
    item = SimpleNamespace(food_id=food.id, grams_low=1, grams_high=2, confirmed=True)
    key = uuid.uuid4()

    def tap(_):
        with Session(engine, expire_on_commit=False) as s:
            m = service.save(s, user, key, date(2001, 1, 1), "search", [item])
            return m.id, len(m.items)

    with ThreadPoolExecutor(4) as pool:
        results = set(pool.map(tap, range(4)))
    assert len(results) == 1 and results.pop()[1] == 1
    with Session(engine) as s:
        assert s.scalar(select(func.count(Meal.id)).where(Meal.user_id == user.id)) == 1
        assert s.scalar(select(func.count(MealItem.id)).join(Meal).where(Meal.user_id == user.id)) == 1
