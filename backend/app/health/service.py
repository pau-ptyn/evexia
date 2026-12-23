from dataclasses import dataclass
from datetime import date, timedelta
from itertools import groupby

from sqlalchemy import delete, exists, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app import clock
from app.errors import ApiError
from app.health import rules
from app.health.schemas import ProfileIn
from app.models import PlanDay, PlanWeek, Profile, Target, User, WeighIn

REVIEW_DAYS = 14
WEIGH_INS_NEEDED = 4  # in each of the two weeks
UNDER_18 = "Evexia is only for adults 18 and older."
STOPPED = "Your weight is now"
BIG_JUMP = 0.10  # of the nearest other weigh-in
SEE_DOCTOR = "Please talk to a doctor or dietitian."


@dataclass(frozen=True)
class Access:
    calories: bool = False
    food_log: bool = False
    weight: bool = False
    plan: bool = False
    protein: bool = False


@dataclass(frozen=True)
class Review:
    changed: bool
    reason: str
    target: Target | None = None
    trend_kg: float | None = None


# Who may use what


def access(profile: Profile | None) -> Access:
    """When two rules apply, the user gets only what both allow."""
    if profile is None or _under_18(profile.birth_date):
        return Access()
    waiting = _needs_doctor(profile)
    free = not (profile.eating_disorder or profile.pregnant_or_breastfeeding or waiting)
    return Access(
        calories=free,
        weight=free,
        food_log=not profile.eating_disorder,
        plan=not (profile.pregnant_or_breastfeeding or waiting),
        protein=free and not profile.kidney_disease,
    )


def message(profile: Profile | None) -> str | None:
    if profile is None:
        return "Answer the health questions to get started."
    if _under_18(profile.birth_date):
        return UNDER_18
    if profile.eating_disorder:
        return "To keep you safe, we do not show calories, food or weight. A doctor or therapist can help you with eating."
    if profile.pregnant_or_breastfeeding:
        return "We do not set targets during pregnancy or breastfeeding. Please ask your doctor what is right for you."
    if _needs_doctor(profile):
        return "Please talk to your doctor first. When you have, tell us in your health answers to get a target."
    return rules.goal_note(profile.goal, profile.goal_kg, profile.height_cm)


def _under_18(born: date) -> bool:
    return rules.age(born, clock.today()) < 18


def _needs_doctor(p: Profile) -> bool:
    return bool((p.kidney_disease or p.other_condition) and not p.doctor_ok)


# Reading


def get_profile(db: Session, user: User) -> Profile | None:
    return db.get(Profile, user.id)


def current_target(db: Session, user: User, on: date) -> Target | None:
    if not access(get_profile(db, user)).calories:
        return None
    return db.scalar(select(Target).where(Target.user_id == user.id, Target.starts_on <= on, ~Target.ended)
                     .order_by(Target.starts_on.desc(), Target.created_at.desc()).limit(1))


def latest_kg(db: Session, user: User, on: date) -> float | None:
    return db.scalar(select(WeighIn.kg).where(WeighIn.user_id == user.id, WeighIn.date <= on)
                     .order_by(WeighIn.date.desc()).limit(1))


def weigh_ins(db: Session, user: User) -> list[WeighIn]:
    _need_weight_access(get_profile(db, user))
    return list(db.scalars(select(WeighIn).where(WeighIn.user_id == user.id).order_by(WeighIn.date)
                           .execution_options(populate_existing=True)))


def weekly_averages(items: list[WeighIn]) -> list[dict]:
    """`items` must be in date order."""
    weeks = [(monday, [i.kg for i in group]) for monday, group in groupby(items, lambda i: clock.monday(i.date))]
    return [dict(monday=monday, average_kg=round(sum(kgs) / len(kgs), 2), count=len(kgs)) for monday, kgs in weeks]


# Changing


def save_profile(db: Session, user: User, data: ProfileIn) -> Profile:
    today = clock.today()
    profile = _lock_profile(db, user)
    if _under_18(data.birth_date):
        if profile:  # they told us their real age, so everything stops until the date is corrected
            profile.birth_date = data.birth_date
            _end_targets(db, user)
            _delete_open_days(db, user, today)
            db.commit()
        raise ApiError(422, "under_18", UNDER_18)

    values = data.model_dump(exclude={"current_kg"}) | {"start_kg": data.current_kg}
    # Without a condition there is nothing for a doctor to agree to. A later condition must be asked about again.
    values["doctor_ok"] = data.doctor_ok and (data.kidney_disease or data.other_condition)
    allowed = access(Profile(**values))
    # A restricted person gets no target, so a bad goal must not stop the restriction from being saved.
    if allowed.calories and (problem := rules.goal_problem(data.goal, data.current_kg, data.goal_kg, data.height_cm)):
        if profile is None or _goal_changed(db, user, profile, data):
            raise ApiError(422, *problem)
        # The goal is not what they are saving, so it must not stop their other answers. A goal that was
        # fine before is reached now, and the weekly review handles that. Any other goal is set aside.
        if not access(profile).calories:
            values["goal"] = "maintain"

    before = _target_inputs(profile)
    replan = profile is not None and any(getattr(profile, n) != values[n] for n in ("place", "days_per_week", "level"))
    if profile:
        for name, value in values.items():
            setattr(profile, name, value)
    else:
        profile = user.profile = Profile(**values)
        db.flush()

    # An unchanged weight is only the form being saved again, not a new weigh-in.
    new_weight = data.current_kg != latest_kg(db, user, today)
    if allowed.weight and new_weight:
        _put_weigh_in(db, user, today, data.current_kg)
    if not allowed.plan:
        _delete_open_days(db, user, today)
    if not allowed.calories:
        _end_targets(db, user)
    elif new_weight or before != _target_inputs(profile) or current_target(db, user, today) is None:
        set_target(db, user, profile, today, profile.goal, data.current_kg)
    db.commit()  # before planning, so a planning error cannot undo a new restriction

    if allowed.plan:
        from app.exercise import service as exercise

        # Next week is planned on Sundays, so a change made today must reach it too.
        for start in [today, today + timedelta(days=1)] if today.weekday() == 6 else [today]:
            if replan:
                exercise.rebuild_week(db, user, start)
            else:
                exercise.ensure_week(db, user, clock.monday(start), start=start)
        db.commit()
    return profile


def add_weigh_in(db: Session, user: User, on: date, kg: float, confirmed: bool = False) -> None:
    today = clock.today()
    if on > today:
        raise ApiError(422, "future_date", "Choose today or an earlier date.")
    profile = _lock_profile(db, user)
    _need_weight_access(profile)
    if not confirmed:
        _check_jump(db, user, profile, on, kg)
    replaced = db.scalar(select(WeighIn.kg).where(WeighIn.user_id == user.id, WeighIn.date == on))
    _put_weigh_in(db, user, on, kg)
    target = current_target(db, user, today)
    if target and replaced and target.reason.startswith(STOPPED):
        target = _undo_stop(db, user, profile, today, replaced) or target
    if target:
        _stop_if_unsafe(db, user, profile, target, today)
    db.commit()


def weekly_review(db: Session, user: User, on: date) -> Review:
    """Saves everything or nothing, even if the caller goes on to use the same session."""
    with db.begin_nested():
        review = _review(db, user, on)
    db.commit()
    return review


def _review(db: Session, user: User, on: date) -> Review:
    profile = _lock_profile(db, user)
    allowed = access(profile)
    if not allowed.calories:
        _end_targets(db, user)
        if not allowed.plan:
            _delete_open_days(db, user, clock.today())
        return Review(False, message(profile))
    target = current_target(db, user, on)
    newer = select(Target.id).where(Target.user_id == user.id, Target.starts_on > on, ~Target.ended).limit(1)
    if db.scalar(newer):  # the job runs after midnight, when the user may already have a new goal
        return Review(False, "You have a new target, so we did not change it.")
    if target is None:
        return Review(False, "You have no target yet. Save your health answers again to get one.")

    before, after = _week(db, user, on - timedelta(days=7)), _week(db, user, on)
    enough = min(len(before), len(after)) >= WEIGH_INS_NEEDED
    after_kg = sum(after) / len(after) if after else None
    before_kg = sum(before) / len(before) if before else None
    trend = round(after_kg - before_kg, 2) if enough else None

    if stopped := _stop_if_unsafe(db, user, profile, target, on):
        return Review(True, stopped.reason, stopped, trend)
    if target.mode == "maintain":
        return Review(False, "Your target keeps your weight steady. Set a new goal when you are ready.", target, trend)
    if len(after) >= WEIGH_INS_NEEDED and _reached(target.mode, after_kg, profile.goal_kg):
        target = _maintain(db, user, profile, on, after_kg,
                           "You reached your goal weight, so this target keeps you there. You can set a new goal.")
        return Review(True, target.reason, target, trend)
    if not enough:
        return Review(False, "Your target stays the same. We need at least 4 weigh-ins in each of the last two weeks.",
                      target)
    if (on - target.starts_on).days < REVIEW_DAYS:
        return Review(False, "Your target stays the same. We wait at least 14 days before changing it.", target, trend)

    move = rules.step(target.mode, before_kg, after_kg)
    plan = _plan(profile, on, target.mode, after_kg, target.kcal + move)
    if plan.mode != target.mode:  # daily need is now at or below the minimum
        target = set_target(db, user, profile, on, target.mode, after_kg)
        return Review(True, target.reason, target, trend)
    if move == 0:
        return Review(False, "Your weight is changing at a good pace, so your target stays the same.", target, trend)
    if plan.kcal == target.kcal:
        return Review(False, "Your target is already at its safe limit, so it stays the same.", target, trend)
    target = set_target(db, user, profile, on, target.mode, after_kg, plan.kcal,
                         _change_reason(target.mode, move, plan.kcal - target.kcal))
    return Review(True, target.reason, target, trend)


def _change_reason(mode: str, move: int, change: int) -> str:
    if (change > 0) != (move > 0):
        return "We adjusted your target to keep it inside the safe limits for your weight now."
    pace = "faster" if (mode == "lose") == (move > 0) else "slower"
    return (f"Your weight is changing {pace} than planned, "
            f"so we {'raised' if change > 0 else 'lowered'} your target by {abs(change)} kcal.")


def _reached(mode: str, kg: float, goal_kg: float) -> bool:
    return kg <= goal_kg if mode == "lose" else kg >= goal_kg


# Helpers. None of these commit.


def _lock_profile(db: Session, user: User) -> Profile | None:
    """One change per user at a time, so a review cannot undo a restriction saved a moment earlier."""
    db.execute(select(User.id).where(User.id == user.id).with_for_update(key_share=True))
    return db.get(Profile, user.id, populate_existing=True)


def _need_weight_access(profile: Profile | None) -> None:
    if not access(profile).weight:
        raise ApiError(403, "not_available", "Weight tracking is not available with your health answers.")


def _goal_changed(db: Session, user: User, p: Profile, data: ProfileIn) -> bool:
    kg = latest_kg(db, user, clock.today()) or p.start_kg
    return (p.goal, p.goal_kg, p.height_cm, kg) != (data.goal, data.goal_kg, data.height_cm, data.current_kg)


def _check_jump(db: Session, user: User, profile: Profile, on: date, kg: float) -> None:
    """A typing mistake, such as 26 for 62, could stop the user's goal."""
    others = db.execute(select(WeighIn.date, WeighIn.kg).where(WeighIn.user_id == user.id, WeighIn.date != on)).all()
    usual = min(others, key=lambda w: abs(w.date - on)).kg if others else profile.start_kg
    if abs(kg - usual) > BIG_JUMP * usual:
        side = "more" if kg > usual else "less"
        raise ApiError(409, "check_weight", f"{kg:g} kg is {abs(kg - usual):.1f} kg {side} than your nearest "
                                            "weigh-in. Is it right?")


def _undo_stop(db: Session, user: User, profile: Profile, today: date, wrong_kg: float) -> Target | None:
    """Bring the goal back when the weight that stopped it was corrected."""
    kg = latest_kg(db, user, today)
    mode = "gain" if profile.goal_kg > kg else "lose"
    if (not rules.unsafe(mode, wrong_kg, profile.height_cm)
            or rules.goal_problem(mode, kg, profile.goal_kg, profile.height_cm)):
        return None
    profile.goal = mode
    return set_target(db, user, profile, today, mode, kg)


def _target_inputs(p: Profile | None) -> tuple | None:
    return p and (p.goal, p.goal_kg, p.height_cm, p.birth_date, p.sex, p.activity, p.kidney_disease)


def _week(db: Session, user: User, last_day: date) -> list[float]:
    return list(db.scalars(select(WeighIn.kg).where(
        WeighIn.user_id == user.id, WeighIn.date > last_day - timedelta(days=7), WeighIn.date <= last_day)))


def _put_weigh_in(db: Session, user: User, on: date, kg: float) -> None:
    db.execute(insert(WeighIn).values(user_id=user.id, date=on, kg=kg)
               .on_conflict_do_update(index_elements=["user_id", "date"], set_={"kg": kg}))


def _end_targets(db: Session, user: User) -> None:
    db.execute(update(Target).where(Target.user_id == user.id, ~Target.ended).values(ended=True))


def _delete_open_days(db: Session, user: User, today: date) -> None:
    """Remove unfinished days from today on, then weeks that have no days left."""
    weeks = select(PlanWeek.id).where(PlanWeek.user_id == user.id)
    db.execute(delete(PlanDay).where(PlanDay.week_id.in_(weeks), PlanDay.date >= today, PlanDay.done_at.is_(None)))
    db.execute(delete(PlanWeek).where(PlanWeek.user_id == user.id, PlanWeek.monday >= clock.monday(today),
                                      ~exists().where(PlanDay.week_id == PlanWeek.id)))


def _plan(p: Profile, on: date, mode: str, kg: float, kcal: float | None = None) -> rules.Plan:
    return rules.plan(mode, kg, p.height_cm, rules.age(p.birth_date, on), p.sex, p.activity, kcal)


def _stop_if_unsafe(db: Session, user: User, profile: Profile, target: Target, on: date) -> Target | None:
    kg = latest_kg(db, user, on)
    if kg is None or not rules.unsafe(target.mode, kg, profile.height_cm):
        return None
    why = "in the underweight range" if target.mode == "lose" else "at BMI 30 or more"
    return _maintain(db, user, profile, on, kg,
                     f"{STOPPED} {why}, so this target keeps it steady. {SEE_DOCTOR}")


def _maintain(db: Session, user: User, profile: Profile, on: date, kg: float, reason: str) -> Target:
    profile.goal = "maintain"
    return set_target(db, user, profile, on, "maintain", kg, reason=reason)


def set_target(db: Session, user: User, profile: Profile, on: date, mode: str, kg: float,
                kcal: float | None = None, reason: str | None = None) -> Target:
    """Start a target on this day, replacing one that started the same day."""
    plan = _plan(profile, on, mode, kg, kcal)
    allowed = access(profile)
    target = db.scalar(select(Target).where(Target.user_id == user.id, Target.starts_on == on, ~Target.ended))
    if target is None:
        target = Target(user_id=user.id, starts_on=on)
        db.add(target)
    target.mode, target.kcal, target.kcal_low, target.kcal_high = plan.mode, plan.kcal, plan.low, plan.high
    target.maintenance_kcal = plan.maintenance
    # Every plan we make includes strength training.
    target.protein_g = rules.protein(kg, profile.height_cm, strength=allowed.plan) if allowed.protein else None
    target.reason = reason or _first_reason(mode, plan)
    db.flush()
    return target


def _first_reason(wanted: str, plan: rules.Plan) -> str:
    if wanted == "lose" and plan.mode == "maintain":
        return f"Your estimated daily need is already low, so we do not suggest eating less. {SEE_DOCTOR}"
    if plan.mode == "maintain":
        return "This is about what we estimate keeps your weight steady."
    side = "below" if plan.mode == "lose" else "above"
    return (f"This is about {abs(plan.kcal - plan.maintenance)} kcal a day {side} "
            "what we estimate keeps your weight steady.")
