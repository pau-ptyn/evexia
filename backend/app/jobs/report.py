from datetime import date, timedelta

from sqlalchemy import func, select

from app.models import WeighIn

# What a person must be allowed to use before they see each part.
NEEDS = {
    "average_kg": ("weight",), "change_kg": ("weight",),
    "average_kcal_low": ("food_log", "calories"), "average_kcal_high": ("food_log", "calories"), "days_logged": ("food_log",),
    "average_protein": ("food_log", "protein"),
    "workouts_done": ("plan",), "workouts_planned": ("plan",),
    "target_changed": ("calories",), "reason": ("calories",),
    "doctor_note": ("weight",),
}


def visible(body: dict, access) -> dict:
    return {k: v for k, v in body.items() if all(getattr(access, need) for need in NEEDS[k])}


def build(db, user, access, monday: date, review) -> dict:
    """Parts with no data are left out."""
    body = {}
    if access.weight:
        body |= _weight(db, user, monday)
    if access.food_log:
        body |= _food(db, user, monday)
    if access.plan:
        from app.exercise import service as exercise

        week = exercise.week_summary(db, user, monday)
        body |= {"workouts_done": week.done, "workouts_planned": week.planned}
    if review:
        body |= {"target_changed": review.changed, "reason": review.reason}
    return visible(body, access)


def _weight(db, user, monday) -> dict:
    now, before = (_average_kg(db, user, m) for m in (monday, monday - timedelta(days=7)))
    if now is None:
        return {}
    change = {} if before is None else {"change_kg": round(round(now, 1) - round(before, 1), 1)}
    return {"average_kg": round(now, 1)} | change


def _average_kg(db, user, monday) -> float | None:
    return db.scalar(select(func.avg(WeighIn.kg)).where(
        WeighIn.user_id == user.id, WeighIn.date >= monday, WeighIn.date < monday + timedelta(days=7)))


def _food(db, user, monday) -> dict:
    """Averages use only the days with food logged. Calories are rounded to 10 because they are estimates."""
    from app.meals import service as meals

    week = (monday + timedelta(days=i) for i in range(7))
    days = [meals.day_total(db, user, d) for d in week if meals.logged_days(db, user, d, d)]
    if not days:
        return {"days_logged": 0}

    def average(values):
        return sum(values) / len(days)

    return {
        "days_logged": len(days),
        "average_kcal_low": round(average(d.kcal[0] for d in days) / 10) * 10,
        "average_kcal_high": round(average(d.kcal[1] for d in days) / 10) * 10,
        "average_protein": round(average(sum(d.protein) / 2 for d in days)),
    }
