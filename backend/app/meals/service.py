from collections import Counter
from collections.abc import Iterable
from datetime import date
from uuid import UUID

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, selectinload

from app import clock
from app.ai import photo
from app.ai.reader import MAX_GRAMS, Reader, ReaderBusy, ReaderLimit, ReadFood
from app.config import settings
from app.errors import ApiError
from app.foods import service as foods
from app.foods.amounts import Amount, portion
from app.health import service as health
from app.meals import quota
from app.models import Food, Meal, MealItem, User

NUTRIENTS = ("kcal", "protein", "carbs", "fat")
CHOOSE = "Choose the food"
NAMES_DIFFER = "It could be another food with different calories"
AMOUNT = "Please check the grams"
TWICE = "This food is already in the list"
IN_SILOG = "A silog already has rice and egg"
MIXED = "Sauces and mixed dishes are hard to judge from a photo"
MAX_TYPED = 5000  # the most grams that can be saved
IN_A_SILOG = ("white-rice", "sinangag", "fried-egg")


def check_access(user: User) -> None:
    if not health.access(user.profile).food_log:
        raise ApiError(403, "not_available", "The food log is not available with your health answers.")


def check_consent(user: User) -> None:
    if user.ai_consent_at is None:
        raise ApiError(403, "ai_consent_needed", "Please agree to how Google may use your food photos and text first.")


# Reading


def read_photo(db: Session, user: User, reader: Reader, data: bytes, hint: str | None) -> dict:
    jpeg = photo.clean(data)
    return _read(db, user, lambda: reader.read_photo(jpeg, hint), typed=None)


def read_text(db: Session, user: User, reader: Reader, text: str) -> dict:
    return _read(db, user, lambda: reader.read_text(text), typed=text)


def _read(db: Session, user: User, ask, typed: str | None) -> dict:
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
        where = "in this photo" if typed is None else "in what you typed"
        raise ApiError(422, "no_food", f"We could not find any food {where}. Try again, or search for your food.")
    items = read_items(db, found, typed)
    return {"items": [i for i, _ in items], "total": nutrition_out(add(n for _, n in items if n)), "scans_left": left}


def read_items(db: Session, found: list[ReadFood], typed: str | None) -> list[tuple[dict, "foods.Nutrition | None"]]:
    """The lines of "Check your meal". `typed` is the user's own text, or None for a photo."""
    matches = [foods.match(db, f.name, f.other_names) for f in found]
    sure = Counter(m.food.id for m in matches if m.food and not m.weak)
    amounts = foods.typed_amounts(db, typed) if typed else {}
    silog = any(m.food and m.food.slug.endswith("silog") for m in matches)
    out, seen = [], set()
    for f, m in zip(found, matches, strict=True):
        reason = _check_reason(db, m, f, typed is None)
        if typed is None:
            widen = settings().grams_widen
            grams, clear = (f.grams_low * (1 - widen), f.grams_likely, f.grams_high * (1 + widen)), True
        else:
            mine = amounts.get(m.food.id, []) if m.food and not m.weak else []
            # Only when each amount surely belongs to one line.
            grams, clear = _typed_grams(m.food, mine[0], f) if len(mine) == sure[m.food.id] == 1 else (_ai(f), True)
        # The reader cuts huge amounts and makes zero 1 gram.
        if not clear or (grams == _ai(f) and (f.grams_high >= MAX_GRAMS or f.grams_high <= 1)):
            reason = reason if reason == CHOOSE else AMOUNT
        if m.food:
            if m.food.id in seen:
                reason = reason or TWICE
            elif silog and m.food.slug in IN_A_SILOG:
                reason = reason or IN_SILOG
            seen.add(m.food.id)
        out.append(_line(f, m, grams, reason))
    return out


def _ai(f: ReadFood) -> tuple[float, float, float]:
    return f.grams_low, f.grams_likely, f.grams_high


def _typed_grams(food: Food, a: Amount, f: ReadFood) -> tuple[tuple[float, float, float], bool]:
    """Low, likely and high grams, and whether they are clear. A typed weight always wins, then our own portion."""
    if a.grams is not None:
        return ((a.grams,) * 3, True) if a.grams <= MAX_TYPED else (_ai(f), False)
    grams, span = portion(a, food.portions, [food.name, *food.aliases])
    if grams is None:
        # Our labels do not say which size is meant. The AI is only doubted far outside all of them.
        return _ai(f), span is None or (f.grams_high >= span[0] / 1.5 and f.grams_low <= span[1] * 1.5)
    if not grams / 3 <= f.grams_likely <= grams * 3 or grams * f.grams_high / f.grams_likely > MAX_TYPED:
        return _ai(f), False
    # As wide as the AI's own range, but no cup or piece is exact.
    low, high = min(0.9, f.grams_low / f.grams_likely), max(1.1, f.grams_high / f.grams_likely)
    return (grams * low, grams, grams * high), True


def _line(f: ReadFood, m: "foods.Match", grams: tuple[float, float, float],
          reason: str | None) -> tuple[dict, "foods.Nutrition | None"]:
    low, likely, high = grams
    n = foods.nutrition(m.food, low, high) if m.food else None
    return {
        "read_name": f.name, "grams_low": round(low, 1), "grams_likely": round(likely, 1),
        "grams_high": round(high, 1), "item": item_out(m.food, low, high, n) if n else None,
        "check": reason is not None, "check_reason": reason, "choices": [food_out(c) for c in m.choices],
    }, n


def _check_reason(db: Session, m: "foods.Match", f: ReadFood, from_photo: bool) -> str | None:
    if m.food is None or m.weak:
        return CHOOSE
    # People know what they typed, so only a big difference is worth asking about.
    allowed = (0.2 if from_photo else 0.5) * m.food.kcal
    for name in f.other_names:
        other = foods.known(db, name)
        if other and abs(other.kcal - m.food.kcal) > allowed:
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
