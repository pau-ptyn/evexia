from dataclasses import dataclass, replace
from datetime import date, timedelta
from itertools import groupby

from sqlalchemy import delete, exists, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app import clock
from app.errors import ApiError
from app.health import rules
from app.health.schemas import ProfileIn
from app.models import PlanDay, PlanWeek, Profile, RewardRequest, Target, User, WeighIn

REVIEW_DAYS = 14
WEIGH_INS_NEEDED = 4  # in each of the two weeks
UNDER_18 = "Evexia is only for adults 18 and older."
STOPPED = "Your weight is now"
BIG_JUMP = 0.10  # of the nearest other weigh-in
SEE_DOCTOR = "Please talk to a doctor or dietitian."
STEADY = "This is about what we estimate keeps your weight steady."
FAST_LOSS = ("Your recent weigh-ins show a quick drop in weight. Please talk to a doctor soon, even if you feel well. "
             "If a weight was typed wrong, you can correct it.")
VERY_LOW = ("Your weight is very low for your height. Please talk to a doctor soon. We do not set a calorie target or an "
            "exercise plan at this weight. Both can come back when your weight goes up.")


@dataclass(frozen=True)
class Access:
    calories: bool = False
    food_log: bool = False
    weight: bool = False
    plan: bool = False
    protein: bool = False
    activity: bool = False  # steps and exercise checks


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
    # Weigh-ins stay open at a very low weight, so the target can come back. A doctor's yes does not lift this.
    very_low = free and rules.very_low(profile.start_kg, profile.height_cm)
    plan = not (profile.pregnant_or_breastfeeding or waiting or very_low)
    return Access(
        calories=free and not very_low,
        weight=free,
        food_log=not profile.eating_disorder,
        plan=plan,
        protein=free and not very_low and not profile.kidney_disease,
        activity=plan and not profile.eating_disorder,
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
    if not access(profile).calories:
        return VERY_LOW
    notes = (rules.weight_note(profile.start_kg, profile.height_cm),
             rules.goal_note(profile.goal, profile.goal_kg, profile.height_cm))
    return " ".join(n for n in notes if n) or None


def page_message(db: Session, user: User) -> str | None:
    """The message for the screens, with what the weigh-ins of the last weeks say."""
    profile = get_profile(db, user)
    text = message(profile)
    if access(profile).calories and _losing_fast(db, user, clock.today()):
        return f"{FAST_LOSS} {text}" if text else FAST_LOSS
    return text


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
            _remove_open_request(db, user)
            db.commit()
        raise ApiError(422, "under_18", UNDER_18)

    values = data.model_dump(exclude={"current_kg"}) | {"start_kg": data.current_kg}
    # Without a condition there is nothing for a doctor to agree to. A later condition must be asked about again.
    values["doctor_ok"] = data.doctor_ok and (data.kidney_disease or data.other_condition)
    allowed = access(Profile(**values))
    # A restricted person gets no target, so a bad goal must not stop the restriction from being saved.
    if allowed.weight and (problem := rules.goal_problem(data.goal, data.current_kg, data.goal_kg, data.height_cm)):
        if profile is None or _goal_changed(db, user, profile, data):
            raise ApiError(422, *problem)
        # The goal is not what they are saving, so it must not stop their other answers. A goal that was
        # fine before is reached now, and the weekly review handles that. Any other goal is set aside.
        if not access(profile).weight:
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
    if not allowed.activity:
        _remove_open_request(db, user)
    if not allowed.calories:
        _end_targets(db, user)
    elif new_weight or before != _target_inputs(profile) or current_target(db, user, today) is None:
        set_target(db, user, profile, today, profile.goal, data.current_kg)
    db.commit()  # before planning, so a planning error cannot undo a new restriction

    if allowed.plan:
        _make_weeks(db, user, today, replan)
    return profile


def _remove_open_request(db: Session, user: User) -> None:
    """The points page closes for this person, so they could not remove their request and QR code there."""
    db.execute(update(RewardRequest).where(RewardRequest.user_id == user.id, RewardRequest.status == "asked").values(
        status="cancelled", decided_at=clock.now(), qr=None))


def add_weigh_in(db: Session, user: User, on: date, kg: float, confirmed: bool = False) -> None:
    today = clock.today()
    if on > today:
        raise ApiError(422, "future_date", "Choose today or an earlier date.")
    profile = _lock_profile(db, user)
    _need_weight_access(profile)
    if not confirmed:
        _check_jump(db, user, profile, on, kg)
    before = access(profile)
    replaced = db.scalar(select(WeighIn.kg).where(WeighIn.user_id == user.id, WeighIn.date == on))
    _put_weigh_in(db, user, on, kg)
    _use_latest_weight(db, user, profile)
    now = access(profile)
    target = _last_target(db, user, today)
    if target and replaced and target.reason.startswith(STOPPED):
        target = _undo_stop(db, user, profile, today, replaced) or target
    if now.calories and (target is None or target.ended):  # back from a very low weight
        target = set_target(db, user, profile, today, profile.goal, profile.start_kg)
    if target and not target.ended:
        _stop_if_unsafe(db, user, profile, target, today)
    if not now.calories:
        _end_targets(db, user)
        _delete_open_days(db, user, today)
    db.commit()
    if now.plan and not before.plan:
        _make_weeks(db, user, today)


def weekly_review(db: Session, user: User, on: date) -> Review:
    """Changes everything or nothing. The caller commits, so its report is saved together with the change."""
    with db.begin_nested():
        return _review(db, user, on)


def _review(db: Session, user: User, on: date) -> Review:
    profile = _lock_profile(db, user)
    if access(profile).weight:
        _use_latest_weight(db, user, profile)
    allowed = access(profile)
    if not allowed.calories:
        _end_targets(db, user)
        if not allowed.plan:
            _delete_open_days(db, user, clock.today())
        return Review(False, message(profile))
    target = current_target(db, user, on)
    newer = select(Target.id).where(Target.user_id == user.id, Target.starts_on > on, ~Target.ended).limit(1)
    fast = _losing_fast(db, user, on)
    if db.scalar(newer):  # the job runs after midnight, when the user may already have a new goal
        return Review(False, FAST_LOSS if fast else "You have a new target, so we did not change it.")
    if target is None:
        return Review(False, FAST_LOSS if fast else "You have no target yet. Save your health answers again to get one.")

    before, after = _week(db, user, on - timedelta(days=7)), _week(db, user, on)
    enough = min(len(before), len(after)) >= WEIGH_INS_NEEDED
    after_kg = sum(after) / len(after) if after else None
    before_kg = sum(before) / len(before) if before else None
    trend = round(after_kg - before_kg, 2) if enough else None

    past_goal = _past_goal(target.mode, after, latest_kg(db, user, on), profile.goal_kg)
    waited = (on - target.starts_on).days >= REVIEW_DAYS
    if fast:
        return _review_fast_loss(db, user, profile, target, on, trend, past_goal, after_kg if enough and waited else None)
    if stopped := _stop_if_unsafe(db, user, profile, target, on):
        return Review(True, stopped.reason, stopped, trend)
    if target.mode == "maintain":
        return Review(False, "Your target stays the same. Set a new goal when you are ready.", target, trend)
    if past_goal:
        target = _maintain(db, user, profile, on, past_goal, _reached(target.mode))
        return Review(True, target.reason, target, trend)
    if not enough:
        return Review(False, "Your target stays the same. We need at least 4 weigh-ins in each of the last two weeks.",
                      target)
    if not waited:
        return Review(False, "Your target stays the same. We wait at least 14 days before changing it.", target, trend)

    move = rules.step(target.mode, before_kg, after_kg)
    plan = _plan(profile, on, target.mode, after_kg, target.kcal + move)
    if plan.mode != target.mode:  # daily need is now at or below the minimum
        target = set_target(db, user, profile, on, target.mode, after_kg, at_least=target.kcal if move > 0 else 0)
        return Review(True, target.reason, target, trend)
    if move == 0:
        return Review(False, "Your weight is changing at a good pace, so your target stays the same.", target, trend)
    # When the weight moves too fast, a lower limit is no reason to give less.
    if plan.kcal == target.kcal or (move > 0 and plan.kcal < target.kcal):
        return Review(False, "Your target is already at its safe limit, so it stays the same.", target, trend)
    target = set_target(db, user, profile, on, target.mode, after_kg, plan.kcal,
                         _change_reason(target.mode, move, plan.kcal - target.kcal))
    return Review(True, target.reason, target, trend)


def _review_fast_loss(db: Session, user: User, profile: Profile, target: Target, on: date, trend: float | None,
                      past_goal: float | None, after_kg: float | None) -> Review:
    """Never lowers the target. `after_kg` is only given when the target may change."""
    keep, mode = target.kcal, target.mode
    if stopped := _stop_if_unsafe(db, user, profile, target, on, at_least=keep):
        return Review(True, f"{FAST_LOSS} We stopped the plan to {mode} weight.", stopped, trend)
    if past_goal and target.mode == "lose":
        target = _maintain(db, user, profile, on, past_goal, _reached("lose"), at_least=keep)
        return Review(True, f"{FAST_LOSS} {target.reason}", target, trend)
    if after_kg and target.mode != "maintain":
        plan = _plan(profile, on, target.mode, after_kg, keep + rules.STEP)
        if plan.mode == target.mode and plan.kcal > keep:
            why = f"We raised your target by {plan.kcal - keep} kcal, because your weight went down quickly."
            target = set_target(db, user, profile, on, target.mode, after_kg, plan.kcal, why)
            return Review(True, f"{FAST_LOSS} {why}", target, trend)
    return Review(False, f"{FAST_LOSS} Your target stays the same.", target, trend)


def _change_reason(mode: str, move: int, change: int) -> str:
    word = "raised" if change > 0 else "lowered"
    if (change > 0) != (move > 0) or abs(change) > rules.STEP:
        return f"We {word} your target by {abs(change)} kcal to keep it inside the safe limits for your weight now."
    pace = "faster" if (mode == "lose") == (move > 0) else "slower"
    return (f"Your weight is changing {pace} than planned, "
            f"so we {word} your target by {abs(change)} kcal.")


def _past_goal(mode: str, week: list[float], latest: float | None, goal_kg: float) -> float | None:
    """The weight that reached the goal: the week's average, or the latest weight when there are few weigh-ins."""
    kg = sum(week) / len(week) if len(week) >= WEIGH_INS_NEEDED else latest
    if kg is None or mode == "maintain":
        return None
    return kg if (kg <= goal_kg if mode == "lose" else kg >= goal_kg) else None


def _reached(mode: str) -> str:
    return f"You reached your goal weight, so we ended the plan to {mode} weight. You can set a new goal."


def _losing_fast(db: Session, user: User, on: date) -> bool:
    """Compares the average of the last 7 days with each of the weeks before it."""
    weeks: dict[int, list[float]] = {}
    for w in db.execute(select(WeighIn.date, WeighIn.kg).where(
            WeighIn.user_id == user.id, WeighIn.date <= on,
            WeighIn.date > on - timedelta(weeks=rules.FAST_LOSS_WEEKS))):
        weeks.setdefault((on - w.date).days // 7, []).append(w.kg)
    if 0 not in weeks:
        return False
    now, *before = (sum(weeks[n]) / len(weeks[n]) for n in sorted(weeks))
    return any(rules.fast_loss(kg, now) for kg in before)


# Helpers. None of these commit.


def _lock_profile(db: Session, user: User) -> Profile | None:
    """One change per user at a time, so a review cannot undo a restriction saved a moment earlier."""
    db.execute(select(User.id).where(User.id == user.id).with_for_update(key_share=True))
    return db.get(Profile, user.id, populate_existing=True)


def _use_latest_weight(db: Session, user: User, profile: Profile) -> None:
    """`start_kg` is the weight that the access rules look at."""
    profile.start_kg = latest_kg(db, user, clock.today()) or profile.start_kg


def _last_target(db: Session, user: User, on: date) -> Target | None:
    """Also one that was ended."""
    return db.scalar(select(Target).where(Target.user_id == user.id, Target.starts_on <= on)
                     .order_by(Target.starts_on.desc(), Target.ended, Target.created_at.desc()).limit(1))


def _make_weeks(db: Session, user: User, today: date, replan: bool = False) -> None:
    from app.exercise import service as exercise

    # Next week is planned on Sundays, so a change made today must reach it too.
    for start in [today, today + timedelta(days=1)] if today.weekday() == 6 else [today]:
        if replan:
            exercise.rebuild_week(db, user, start)
        else:
            exercise.ensure_week(db, user, clock.monday(start), start=start)
    db.commit()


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


def _stop_if_unsafe(db: Session, user: User, profile: Profile, target: Target, on: date,
                    at_least: int = 0) -> Target | None:
    kg = latest_kg(db, user, on)
    if kg is None or not rules.unsafe(target.mode, kg, profile.height_cm):
        return None
    why = "in the underweight range" if target.mode == "lose" else "at BMI 30 or more"
    return _maintain(db, user, profile, on, kg,
                     f"{STOPPED} {why}, so we stopped the plan to {target.mode} weight. {SEE_DOCTOR}", at_least)


def _maintain(db: Session, user: User, profile: Profile, on: date, kg: float, reason: str,
              at_least: int = 0) -> Target:
    profile.goal = "maintain"
    return set_target(db, user, profile, on, "maintain", kg, reason=reason, at_least=at_least)


def set_target(db: Session, user: User, profile: Profile, on: date, mode: str, kg: float,
                kcal: float | None = None, reason: str | None = None, at_least: int = 0) -> Target:
    """Start a target on this day, replacing one that started the same day."""
    plan = _plan(profile, on, mode, kg, kcal)
    if plan.kcal < at_least:
        plan = replace(plan, kcal=at_least, low=max(at_least - rules.SPREAD, plan.low), high=at_least + rules.SPREAD)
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
    if plan.kcal == rules.MINIMUM_KCAL[profile.sex] > plan.maintenance:
        least = (f"We never suggest less than {plan.kcal:,} kcal a day. That is about "
                 f"{plan.kcal - plan.maintenance} kcal more than your estimated daily need.")
        target.reason = least if target.reason == STEADY else f"{target.reason} {least}"
    db.flush()
    return target


def _first_reason(wanted: str, plan: rules.Plan) -> str:
    if wanted == "lose" and plan.mode == "maintain":
        return f"Your estimated daily need is already low, so we do not suggest eating less. {SEE_DOCTOR}"
    if plan.mode == "maintain":
        return STEADY
    side = "below" if plan.mode == "lose" else "above"
    return (f"This is about {abs(plan.kcal - plan.maintenance)} kcal a day {side} "
            "what we estimate keeps your weight steady.")
