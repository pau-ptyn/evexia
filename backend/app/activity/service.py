"""Steps counted by the phone and exercises checked by the camera. They never change the calorie target."""

from datetime import UTC, date, datetime, timedelta
from uuid import UUID

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app import clock
from app.auth.service import terms_ok
from app.errors import ApiError
from app.health import service as health
from app.models import ExerciseCheck, StepDay, User

OLDEST_DAYS = 7
CHECKS_PER_DAY = 50  # so nobody can fill the table


def check_access(user: User) -> None:
    if not health.access(user.profile).activity:
        raise ApiError(403, "not_available", "Steps and exercise checks are not available with your health answers.")


def check_terms(user: User) -> None:
    if not terms_ok(user):
        raise ApiError(403, "terms_needed", "Please read and agree to the new terms first.")


def week(db: Session, user: User, monday: date) -> list[dict]:
    """Always seven days. Steps are empty for a day without a number."""
    if monday.weekday() != 0 or not 2000 <= monday.year < 2100:
        raise ApiError(422, "invalid", "A week starts on a Monday.")
    dates = [monday + timedelta(days=n) for n in range(7)]
    steps = dict(db.execute(select(StepDay.date, StepDay.steps).where(
        StepDay.user_id == user.id, StepDay.date.between(dates[0], dates[-1]))).all())
    checks: dict[date, list[dict]] = {d: [] for d in dates}
    for c in db.scalars(select(ExerciseCheck).where(
            ExerciseCheck.user_id == user.id, ExerciseCheck.date.between(dates[0], dates[-1]))
            .order_by(ExerciseCheck.at, ExerciseCheck.id)):
        checks[c.date].append(check_out(c))
    return [{"date": d, "steps": steps.get(d), "checks": checks[d]} for d in dates]


def save_steps(db: Session, user: User, days: list[tuple[date, int]], deleted_at: datetime | None) -> list[dict]:
    """Keeps the higher number for a day, so a late or repeated request cannot lower it. Days out of range are
    skipped, because one wrong date must not stop the good ones.

    `deleted_at` is the last deletion that the phone knows. If there was a newer one, its numbers can hold deleted
    steps, so nothing is saved. The lock makes a deletion at the same moment wait, or makes us see it."""
    now = db.scalar(select(User.steps_deleted_at).where(User.id == user.id).with_for_update(key_share=True))
    if now != deleted_at:
        db.rollback()
        raise ApiError(409, "steps_deleted", "Your saved steps were deleted. Your phone counts from zero again.")
    today = clock.today()
    best: dict[date, int] = {}
    for on, steps in days:
        if today - timedelta(days=OLDEST_DAYS) <= on <= today:
            best[on] = max(steps, best.get(on, 0))
    if not best:
        db.rollback()
        return []
    new = insert(StepDay).values([dict(user_id=user.id, date=d, steps=best[d]) for d in sorted(best)])
    saved = db.execute(new.on_conflict_do_update(
        index_elements=["user_id", "date"], set_={"steps": func.greatest(StepDay.steps, new.excluded.steps)},
    ).returning(StepDay.date, StepDay.steps)).all()
    db.commit()
    return [{"date": d, "steps": steps} for d, steps in sorted(saved)]


def remove_steps(db: Session, user: User) -> None:
    """Also writes down the time, so a phone that still has the old numbers cannot bring them back."""
    user.steps_deleted_at = clock.now()
    db.flush()  # locks the person's row first, so a save at the same moment is either deleted below or refused
    db.execute(delete(StepDay).where(StepDay.user_id == user.id))
    db.commit()


def add_check(db: Session, user: User, client_id: UUID, exercise: str, reps: int | None, seconds: int) -> dict:
    """Safe to call again: the same client_id gives the check that was saved first."""
    # One new check per user at a time, so requests at once cannot save it twice or pass the limit.
    db.execute(select(User.id).where(User.id == user.id).with_for_update(key_share=True))
    check = db.scalar(select(ExerciseCheck).where(
        ExerciseCheck.user_id == user.id, ExerciseCheck.client_id == client_id))
    if check is None:
        now = clock.now()
        today = now.astimezone(clock.MANILA).date()
        saved = db.scalar(select(func.count()).select_from(ExerciseCheck).where(
            ExerciseCheck.user_id == user.id, ExerciseCheck.date == today))
        if saved >= CHECKS_PER_DAY:
            raise ApiError(429, "check_limit", f"You can save {CHECKS_PER_DAY} exercise checks a day. "
                                               "You can save more tomorrow.")
        check = ExerciseCheck(user_id=user.id, client_id=client_id, date=today, exercise=exercise, reps=reps,
                              seconds=seconds, at=now)
        db.add(check)
    db.commit()
    return check_out(check)


def remove_check(db: Session, user: User, check_id: UUID) -> None:
    gone = db.execute(delete(ExerciseCheck).where(ExerciseCheck.id == check_id, ExerciseCheck.user_id == user.id))
    db.commit()
    if not gone.rowcount:
        raise ApiError(404, "check_not_found", "This exercise check was not found.")


def check_out(c: ExerciseCheck) -> dict:
    return {"id": c.id, "exercise": c.exercise, "reps": c.reps, "seconds": c.seconds, "at": c.at.astimezone(UTC)}
