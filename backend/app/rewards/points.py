"""Points and badges, worked out each time from the saved steps and camera checks. Nothing here is stored."""

from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app import clock
from app.models import ExerciseCheck, StepDay, User

RULES = {"steps_per_point": 1000, "reps_per_point": 5, "seconds_per_point": 15,
         "steps_max": 8, "exercise_max": 12, "day_max": 20, "week_max": 100}

# id, name, text, need
BADGES = [
    ("first_check", "First stitch", "Save your first camera check", 1),
    ("squats_100", "Strong legs", "100 squats in all", 100),
    ("push_ups_100", "Strong arms", "100 push-ups in all", 100),
    ("plank_60", "Steady ship", "Hold one plank for 1 minute", 60),
    ("steps_5000", "Good walk", "5,000 steps in one day", 5000),
    ("steps_100000", "Long road", "100,000 steps in all", 100_000),
    ("active_10", "Ten good days", "10 days with a point", 10),
    ("points_500", "Full cloth", "500 points in all", 500),
]
BEST_OF = {"plank_60", "steps_5000"}  # the best one counts. The other badges add up.

Check = tuple[date, str, int | None, int]  # date, exercise, reps, seconds


@dataclass(frozen=True)
class DayPoints:
    date: date
    steps: int
    squats: int  # never more than the seconds of each check
    push_ups: int
    plank_seconds: int
    step_points: int
    exercise_points: int
    points: int  # after the limits of the day and the week


@dataclass(frozen=True)
class Summary:
    earned: int
    today: dict
    week_total: int
    badges: list[dict]
    days: list[DayPoints]  # days with any activity, oldest first


def summary(db: Session, user: User, today: date | None = None) -> Summary:
    today = today or clock.today()
    steps = dict(db.execute(select(StepDay.date, StepDay.steps).where(StepDay.user_id == user.id)).all())
    checks = [tuple(row) for row in db.execute(
        select(ExerciseCheck.date, ExerciseCheck.exercise, ExerciseCheck.reps, ExerciseCheck.seconds)
        .where(ExerciseCheck.user_id == user.id))]
    days = day_points(steps, checks)
    now = next((d for d in days if d.date == today), None)
    return Summary(
        earned=sum(d.points for d in days),
        today={"steps": now.step_points if now else 0, "exercise": now.exercise_points if now else 0,
               "total": now.points if now else 0},
        week_total=sum(d.points for d in days if clock.monday(d.date) == clock.monday(today)),
        badges=badges(days, checks),
        days=days,
    )


def day_points(steps: dict[date, int], checks: Iterable[Check]) -> list[DayPoints]:
    """Days without activity are left out. The oldest days fill the week first."""
    done: dict[date, dict[str, int]] = defaultdict(lambda: {"squat": 0, "push_up": 0, "plank": 0})
    for on, exercise, reps, seconds in checks:
        if reps is None:
            done[on]["plank"] += seconds
        else:
            done[on][exercise] += min(reps, seconds)
    week: dict[date, int] = defaultdict(int)
    days = []
    for on in sorted(done.keys() | {d for d, n in steps.items() if n > 0}):
        walked, did = steps.get(on, 0), done[on]
        step_points = min(walked // RULES["steps_per_point"], RULES["steps_max"])
        exercise_points = min((did["squat"] + did["push_up"]) // RULES["reps_per_point"]
                              + did["plank"] // RULES["seconds_per_point"], RULES["exercise_max"])
        monday = clock.monday(on)
        points = min(step_points + exercise_points, RULES["day_max"], RULES["week_max"] - week[monday])
        week[monday] += points
        days.append(DayPoints(date=on, steps=walked, squats=did["squat"], push_ups=did["push_up"],
                              plank_seconds=did["plank"], step_points=step_points,
                              exercise_points=exercise_points, points=points))
    return days


def badges(days: list[DayPoints], checks: Iterable[Check]) -> list[dict]:
    longest: dict[date, int] = defaultdict(int)  # the longest single plank of each day
    checked = set()
    for on, _, reps, seconds in checks:
        checked.add(on)
        if reps is None:
            longest[on] = max(longest[on], seconds)
    have = {id: 0 for id, *_ in BADGES}
    earned_on: dict[str, date] = {}
    for d in days:
        new = {"first_check": int(d.date in checked), "squats_100": d.squats, "push_ups_100": d.push_ups,
               "plank_60": longest[d.date], "steps_5000": d.steps, "steps_100000": d.steps,
               "active_10": int(d.points > 0), "points_500": d.points}
        for id, _, _, need in BADGES:
            have[id] = max(have[id], new[id]) if id in BEST_OF else have[id] + new[id]
            if have[id] >= need:
                earned_on.setdefault(id, d.date)
    return [{"id": id, "name": name, "text": text, "have": min(have[id], need), "need": need,
             "earned_on": earned_on.get(id)} for id, name, text, need in BADGES]
