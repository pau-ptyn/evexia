from calendar import monthrange
from dataclasses import dataclass
from datetime import date, timedelta

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, selectinload

from app import clock
from app.errors import ApiError
from app.exercise import planner
from app.models import Exercise, PlanDay, PlanItem, PlanWeek, Profile, Report, User

WEEK = timedelta(days=7)


@dataclass
class WeekSummary:
    done: int
    planned: int
    cardio_minutes: int
    strength_days: int


def _access(user: User):
    from app.health.service import access

    return access(user.profile)


def _need_plan(user: User) -> None:
    if not _access(user).plan:
        raise ApiError(403, "not_available", "An exercise plan is not available for your account.")


# Making a week


def ensure_week(db: Session, user: User, monday: date, start: date | None = None) -> PlanWeek:
    """Plan the missing days from `start` on, or after the last saved day. Safe to call again."""
    _need_plan(user)
    week = _open_week(db, user, monday)
    _fill(db, user, week, start)
    return week


def rebuild_week(db: Session, user: User, on: date) -> PlanWeek:
    """Plan again from `on` after the place, days or level changed. Past and finished days stay."""
    _need_plan(user)
    week = _open_week(db, user, clock.monday(on))
    db.execute(delete(PlanDay).where(PlanDay.week_id == week.id, PlanDay.date >= on, PlanDay.done_at.is_(None)))
    _fill(db, user, week, on)
    return week


def _open_week(db: Session, user: User, monday: date) -> PlanWeek:
    """Find or create the week and lock it, so two calls at once wait for each other."""
    db.execute(insert(PlanWeek).values(user_id=user.id, monday=monday, step=_next_step(db, user, monday))
               .on_conflict_do_nothing())
    return db.scalar(select(PlanWeek).where(PlanWeek.user_id == user.id, PlanWeek.monday == monday)
                     .with_for_update().execution_options(populate_existing=True))


def _fill(db: Session, user: User, week: PlanWeek, start: date | None) -> None:
    days = db.scalars(select(PlanDay).where(PlanDay.week_id == week.id)
                      .execution_options(populate_existing=True))
    saved = {d.date: d for d in days}
    start = start or max(saved, default=week.monday - timedelta(days=1)) + timedelta(days=1)
    dates = [week.monday + timedelta(days=n) for n in range(7)]
    if any(d >= start and d not in saved for d in dates):
        for on, plan in zip(dates, _pattern(db, user.profile, week.monday), strict=True):
            if on < start or on in saved:
                continue
            before = saved.get(on - timedelta(days=1))
            if before and before.done_at and _muscles(before.items) & _muscles(plan.items):
                plan = planner.Day()  # rest instead of the same muscles two days in a row
            db.add(PlanDay(
                week_id=week.id, date=on, kind=plan.kind, title=plan.title, pose=plan.pose,
                minutes=plan.minutes, items=[
                    PlanItem(position=p, exercise_id=i.exercise.id, sets=i.sets, reps=i.reps,
                             seconds=i.seconds, minutes=i.minutes) for p, i in enumerate(plan.items)]))
    db.commit()
    db.refresh(week, ["days"])


def _muscles(items) -> set[str]:
    return {i.exercise.muscle for i in items if i.exercise.kind == "strength"} - {"core"}


def _pattern(db: Session, profile: Profile, monday: date) -> list[planner.Day]:
    """The week as the rules make it, using the step of that week or the latest one before it."""
    library = {e.id: e for e in db.scalars(select(Exercise))}
    if not library:
        raise RuntimeError("No exercises. Run: python -m app.exercise.seed")
    step = db.scalar(select(PlanWeek.step).where(PlanWeek.user_id == profile.user_id, PlanWeek.monday <= monday)
                     .order_by(PlanWeek.monday.desc()).limit(1))
    return planner.plan_week(library, profile.place, profile.level, profile.days_per_week, step or 0)


def _next_step(db: Session, user: User, monday: date) -> int:
    """One step up after two full weeks at the same step."""
    last = db.scalars(select(PlanWeek).where(PlanWeek.user_id == user.id, PlanWeek.monday < monday)
                      .order_by(PlanWeek.monday.desc()).limit(2)).all()
    if not last:
        return 0
    ready = ([w.monday for w in last] == [monday - WEEK, monday - 2 * WEEK]
             and last[0].step == last[1].step and all(_completed(w) for w in last))
    return min(last[0].step + ready, planner.MAX_STEP)


def _completed(week: PlanWeek) -> bool:
    return len(week.days) == 7 and all(d.done_at for d in week.days if d.kind == "workout")


# Reading


def _days(user: User, start: date, end: date):
    return (select(PlanDay).join(PlanWeek)
            .where(PlanWeek.user_id == user.id, PlanDay.date.between(start, end)).order_by(PlanDay.date)
            .options(selectinload(PlanDay.items).joinedload(PlanItem.exercise)))


def day(db: Session, user: User, on: date) -> PlanDay | None:
    return db.scalar(_days(user, on, on)) if _access(user).plan else None


def week_summary(db: Session, user: User, monday: date) -> WeekSummary:
    days = db.scalars(_days(user, monday, monday + timedelta(days=6))).all() if _access(user).plan else []
    done = [d for d in days if d.done_at]
    return WeekSummary(
        done=len(done),
        planned=sum(d.kind == "workout" for d in days),
        cardio_minutes=sum(i.minutes or 0 for d in done for i in d.items if i.exercise.kind == "cardio"),
        strength_days=sum(any(i.exercise.kind == "strength" for i in d.items) for d in done))


def state(d: PlanDay) -> str:
    today = clock.today()
    if d.kind == "rest":
        return "rest"
    if d.done_at:
        return "done"
    return "today" if d.date == today else "missed" if d.date < today else "upcoming"


def day_out(d: PlanDay) -> dict:
    return _out(d.date, state(d), d.title, d.minutes, d.pose, [
        {"exercise": i.exercise.id, "name": i.exercise.name, "sets": i.sets, "reps": i.reps, "seconds": i.seconds, "minutes": i.minutes,
         "pose": i.exercise.pose, "steps": i.exercise.steps} for i in d.items])


def _out(on: date, state: str | None, title="", minutes=0, pose: str | None = None, items=()) -> dict:
    return {"date": on, "state": state, "title": title, "minutes": minutes, "pose": pose, "items": list(items)}


def month(db: Session, user: User, first: date) -> list[dict]:
    """Every day of the month. State is empty for days without a plan. Never creates rows."""
    dates = [first.replace(day=n + 1) for n in range(monthrange(first.year, first.month)[1])]
    if not _access(user).plan:
        return [_out(d, None) for d in dates]
    saved = {d.date: d for d in db.scalars(_days(user, dates[0], dates[-1]))}
    today = clock.today()
    usual = _pattern(db, user.profile, clock.monday(today)) if dates[-1] >= today else []

    def one(on: date) -> dict:
        if on in saved:
            return day_out(saved[on])
        if on < today:
            return _out(on, None)
        p = usual[on.weekday()]
        return _out(on, "rest" if p.kind == "rest" else "expected", p.title, p.minutes, p.pose)

    return [one(d) for d in dates]


def one_day(db: Session, user: User, on: date) -> dict | None:
    _need_plan(user)
    d = day(db, user, on)
    return day_out(d) if d else None


def reports(db: Session, user: User) -> list[dict]:
    """Old reports show only what the user may see now."""
    from app.jobs.report import visible

    allowed = _access(user)
    rows = db.scalars(select(Report).where(Report.user_id == user.id).order_by(Report.monday.desc()))
    return [{"monday": r.monday, "body": visible(r.body, allowed)} for r in rows]


# Changing


def _locked_week(db: Session, user: User, on: date) -> dict[date, PlanDay]:
    """The saved days of that week. The lock makes two quick taps wait for each other."""
    _need_plan(user)
    monday = clock.monday(on)
    db.scalar(select(PlanWeek.id).where(PlanWeek.user_id == user.id, PlanWeek.monday == monday).with_for_update())
    days = db.scalars(_days(user, monday, monday + timedelta(days=6)).execution_options(populate_existing=True))
    week = {d.date: d for d in days}
    if on not in week:
        raise ApiError(404, "no_plan", "There is no saved plan for this day.")
    if week[on].kind == "rest":
        raise ApiError(409, "rest_day", "This is a rest day.")
    return week


def set_done(db: Session, user: User, on: date, done: bool) -> dict:
    d = _locked_week(db, user, on)[on]
    if on != clock.today():
        raise ApiError(409, "not_today", "You can only change today's workout.")
    d.done_at = (d.done_at or clock.now()) if done else None
    db.commit()
    return day_out(d)


def _full_body(d: PlanDay) -> bool:
    return d.title.startswith(planner.SESSIONS["full"][0])


def move(db: Session, user: User, on: date, to: date) -> list[dict]:
    """Swap a workout with a rest day in the same week."""
    week = _locked_week(db, user, on)
    if clock.monday(to) != clock.monday(on):
        raise ApiError(409, "other_week", "Choose a day in the same week.")
    if week[on].done_at:
        raise ApiError(409, "already_done", "This workout is already done.")
    if min(on, to) < clock.today():
        raise ApiError(409, "day_passed", "This day has passed. Choose today or a later day.")
    if to not in week or week[to].kind != "rest":
        raise ApiError(409, "not_a_rest_day", "Choose a rest day.")
    workout, rest = week[on], week[to]
    beside = [week.get(to + timedelta(days=n)) for n in (-1, 1)]
    if _full_body(workout) and any(d and d is not workout and _full_body(d) for d in beside):
        raise ApiError(409, "needs_rest", "Leave a day between two full body days. Choose another day.")
    # Two days cannot share a date, so the workout waits on an unused date for a moment.
    for d, new in ((workout, date.min), (rest, on), (workout, to)):
        d.date = new
        db.flush()
    db.commit()
    return [day_out(d) for d in sorted(week.values(), key=lambda d: d.date)]
