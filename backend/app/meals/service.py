from collections.abc import Iterable
from datetime import date
from uuid import UUID

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, selectinload

from app import clock
from app.ai import photo
from app.ai.reader import Reader, ReaderBusy, ReaderLimit, ReadFood
from app.config import settings
from app.errors import ApiError
from app.foods import service as foods
from app.health import service as health
from app.meals import quota
from app.models import Food, Meal, MealItem, User

NUTRIENTS = ("kcal", "protein", "carbs", "fat")
CHOOSE = "Choose the food"
NAMES_DIFFER = "It could be another food with different calories"
MIXED = "Sauces and mixed dishes are hard to judge from a photo"


def check_access(user: User) -> None:
    if not health.access(user.profile).food_log:
        raise ApiError(403, "not_available", "The food log is not available with your health answers.")


def check_consent(user: User) -> None:
    if user.ai_consent_at is None:
        raise ApiError(403, "ai_consent_needed", "Please agree to how Google may use your food photos and text first.")


# Reading


def read_photo(db: Session, user: User, reader: Reader, data: bytes, hint: str | None) -> dict:
    jpeg = photo.clean(data)
    return _read(db, user, lambda: reader.read_photo(jpeg, hint), from_photo=True)


def read_text(db: Session, user: User, reader: Reader, text: str) -> dict:
    return _read(db, user, lambda: reader.read_text(text), from_photo=False)


def _read(db: Session, user: User, ask, from_photo: bool) -> dict:
    day = clock.today()
    left = quota.take(db, user.id, day)
    try:
        found = ask()
    except ReaderLimit:
        quota.give_back(db, user.id, day)
        raise ApiError(429, "scan_limit", "Food reading has reached its limit for now. "
                                          "Try again later, or search for your food.") from None
    except ReaderBusy as e:
        if not e.used:
            quota.give_back(db, user.id, day)
        raise ApiError(503, "reader_busy", "Food reading is busy right now. "
                                           "Try again in a minute, or search for your food.") from None
    if not found:
        where = "in this photo" if from_photo else "in what you typed"
        raise ApiError(422, "no_food", f"We could not find any food {where}. Try again, or search for your food.")
    items, parts = [], []
    for f in found:
        item, nutrition = _read_item(db, f, from_photo)
        items.append(item)
        if nutrition:
            parts.append(nutrition)
    return {"items": items, "total": nutrition_out(add(parts)), "scans_left": left}


def _read_item(db: Session, f: ReadFood, from_photo: bool) -> tuple[dict, "foods.Nutrition | None"]:
    widen = settings().grams_widen if from_photo else 0  # what the user typed is not a guess
    low, high = f.grams_low * (1 - widen), f.grams_high * (1 + widen)
    m = foods.match(db, f.name, f.other_names)
    reason = _check_reason(db, m, f, from_photo)
    n = foods.nutrition(m.food, low, high) if m.food else None
    return {
        "read_name": f.name, "grams_low": round(low, 1), "grams_likely": round(f.grams_likely, 1),
        "grams_high": round(high, 1), "item": item_out(m.food, low, high, n) if n else None,
        "check": reason is not None, "check_reason": reason, "choices": [food_out(c) for c in m.choices],
    }, n


def _check_reason(db: Session, m: "foods.Match", f: ReadFood, from_photo: bool) -> str | None:
    if m.food is None or m.weak:
        return CHOOSE
    # People know what they typed, so only a big difference is worth asking about.
    allowed = (0.2 if from_photo else 0.5) * m.food.kcal
    for name in f.other_names:
        other = foods.match(db, name, [])
        if other.food and not other.weak and abs(other.food.kcal - m.food.kcal) > allowed:
            return NAMES_DIFFER
    return MIXED if from_photo and m.food.mixed else None


# Saving


def preview(db: Session, items: list) -> dict:
    table = _foods(db, items)
    ns = [foods.nutrition(table[i.food_id], i.grams_low, i.grams_high) for i in items]
    return {"items": [item_out(table[i.food_id], i.grams_low, i.grams_high, n)
                      for i, n in zip(items, ns, strict=True)],
            "total": nutrition_out(add(ns))}


def save(db: Session, user: User, client_id: UUID, day: date, method: str, items: list) -> Meal:
    """Safe to call again: the same client_id gives the meal that was saved first."""
    same = _meals(user).where(Meal.client_id == client_id)
    if old := db.scalar(same):
        return old
    if day > clock.today():
        raise ApiError(422, "future_date", "You can only log food for today or earlier.")
    if not all(i.confirmed for i in items):
        raise ApiError(422, "please_check", 'Please check the foods marked "Not sure" before saving.')
    table = _foods(db, items)
    # A second request at the same moment waits here, then finds nothing to insert.
    meal_id = db.scalar(insert(Meal).values(user_id=user.id, client_id=client_id, date=day, method=method,
                                                created_at=func.clock_timestamp())
                        .on_conflict_do_nothing(index_elements=["user_id", "client_id"]).returning(Meal.id))
    if meal_id:
        for position, i in enumerate(items):
            food = table[i.food_id]
            n = foods.nutrition(food, i.grams_low, i.grams_high)
            ranges = {f"{k}_{end}": v for k in NUTRIENTS for end, v in zip(("low", "high"), getattr(n, k), strict=True)}
            db.add(MealItem(meal_id=meal_id, position=position, food_id=food.id, name=food.name,
                            source_label=food.source_label, grams_low=i.grams_low, grams_high=i.grams_high, **ranges))
    db.commit()
    return db.scalars(same).one()


def _foods(db: Session, items: list) -> dict[int, Food]:
    ids = {i.food_id for i in items}
    table = {f.id: f for f in db.scalars(select(Food).where(Food.id.in_(ids)))}
    if ids - table.keys():
        raise ApiError(422, "food_not_found", "One of these foods is no longer in our list. Please choose it again.")
    return table


# Saved meals


def _meals(user: User):
    return select(Meal).where(Meal.user_id == user.id).options(selectinload(Meal.items))


def meals_on(db: Session, user: User, on: date) -> list[Meal]:
    return list(db.scalars(_meals(user).where(Meal.date == on).order_by(Meal.created_at, Meal.id)))


def remove(db: Session, user: User, meal_id: UUID) -> None:
    gone = db.execute(delete(Meal).where(Meal.id == meal_id, Meal.user_id == user.id))  # its items go with it
    db.commit()
    if not gone.rowcount:
        raise ApiError(404, "meal_not_found", "This meal was not found.")


def day_total(db: Session, user: User, on: date) -> "foods.Nutrition":
    return add(i for m in meals_on(db, user, on) for i in map(saved_nutrition, m.items))


def logged_days(db: Session, user: User, start: date, end: date) -> int:
    """Days with at least one meal, from start to end, both included."""
    return db.scalar(select(func.count(Meal.date.distinct()))
                     .where(Meal.user_id == user.id, Meal.date.between(start, end)))


# Shapes


def saved_nutrition(i: MealItem) -> "foods.Nutrition":
    return foods.Nutrition(**{k: (getattr(i, f"{k}_low"), getattr(i, f"{k}_high")) for k in NUTRIENTS})


def add(parts: Iterable["foods.Nutrition"]) -> "foods.Nutrition":
    parts = list(parts)
    return foods.Nutrition(**{k: tuple(sum(getattr(p, k)[end] for p in parts) for end in (0, 1)) for k in NUTRIENTS})


def nutrition_out(n: "foods.Nutrition") -> dict:
    return {k: [round(v, 1) for v in getattr(n, k)] for k in NUTRIENTS}


def food_out(f: Food) -> dict:
    return {"id": f.id, "name": f.name, "source_label": f.source_label, "kcal_100g": f.kcal, "portions": f.portions}


def item_out(f: Food, low: float, high: float, n: "foods.Nutrition") -> dict:
    return {"food": food_out(f), "grams_low": round(low, 1), "grams_high": round(high, 1)} | nutrition_out(n)


def meal_out(m: Meal) -> dict:
    return {
        "id": m.id, "client_id": m.client_id, "date": m.date, "method": m.method,
        "items": [{"food_id": i.food_id, "name": i.name, "source_label": i.source_label, "grams_low": i.grams_low,
                   "grams_high": i.grams_high} | nutrition_out(saved_nutrition(i)) for i in m.items],
        "total": nutrition_out(add(map(saved_nutrition, m.items))),
    }
