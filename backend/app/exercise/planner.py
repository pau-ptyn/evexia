"""Fixed rules that turn a place, a level and a number of days into a week. No database, no dates."""

from collections.abc import Mapping
from dataclasses import dataclass, field

from app.models import Exercise

MAX_STEP = 5
WARM_UP_MINUTES = 5
STRETCH_SECONDS = 60
SECONDS_PER_REP = 4
REST_SECONDS = 60
SETUP_SECONDS = 60
MOST_STRENGTH_ITEMS = 4

# Exercises that can replace each other, best choice first.
POOLS = {
    "warm-up": ["warm-up-march"],
    "chest": ["machine-chest-press", "dumbbell-floor-press", "dumbbell-bench-press", "barbell-bench-press",
              "incline-dumbbell-press", "raised-feet-push-up", "wide-push-up", "incline-push-up", "push-up"],
    "shoulders": ["machine-shoulder-press", "dumbbell-shoulder-press", "seated-dumbbell-press",
                  "band-shoulder-press"],
    "triceps": ["triceps-pushdown", "rope-pushdown", "dumbbell-kickback", "overhead-triceps-extension",
                "close-push-up", "close-incline-push-up"],
    "back": ["seated-cable-row", "lat-pulldown", "barbell-row", "underhand-pulldown", "one-arm-row",
             "dumbbell-row", "band-pull-apart", "superman"],
    "biceps": ["cable-curl", "dumbbell-curl"],
    "squat": ["leg-press", "barbell-squat", "leg-extension", "goblet-squat", "dumbbell-squat", "half-squat",
              "bodyweight-squat"],
    "hinge": ["seated-leg-curl", "lying-leg-curl", "romanian-deadlift", "cable-pull-through",
              "stiff-leg-dumbbell-deadlift", "single-leg-bridge", "glute-bridge", "glute-kickback"],
    "lunge": ["dumbbell-split-squat", "dumbbell-lunge", "walking-lunge", "step-up"],
    "calves": ["standing-calf-raise", "seated-calf-raise", "dumbbell-calf-raise"],
    "core": ["side-plank", "dead-bug", "plank", "crunch", "reverse-crunch", "cross-body-crunch"],
    "walk": ["treadmill-walk", "outdoor-walk"],
    "stretch": ["shoulder-stretch", "middle-back-stretch", "childs-pose", "hip-flexor-stretch",
                "calf-stretch", "hamstring-stretch"],
}
HELD = {"plank", "side-plank"}  # counted in seconds, not reps

# Each session is a title and its slots: (pool, which choice). The strength slots are cut at four.
SESSIONS = {
    "push": ("Push day", [("warm-up", 0), ("chest", 0), ("shoulders", 0), ("triceps", 0), ("core", 1),
                          ("stretch", 0)]),
    "push_b": ("Push day", [("warm-up", 0), ("chest", 1), ("shoulders", 1), ("triceps", 1), ("core", 0),
                            ("stretch", 0)]),
    "pull": ("Pull day", [("warm-up", 0), ("back", 0), ("back", 1), ("biceps", 0), ("core", 0), ("core", 2),
                          ("stretch", 1)]),
    "legs": ("Leg day", [("warm-up", 0), ("squat", 0), ("hinge", 0), ("lunge", 0), ("calves", 0),
                         ("stretch", 3)]),
    "legs_b": ("Leg day", [("warm-up", 0), ("lunge", 1), ("squat", 1), ("hinge", 1), ("calves", 1),
                           ("stretch", 3)]),
    "full": ("Full body day", [("walk", 0), ("squat", 0), ("chest", 0), ("back", 0), ("core", 0),
                               ("stretch", 2)]),
    "full_b": ("Full body day", [("walk", 0), ("lunge", 0), ("chest", 1), ("back", 1), ("core", 1),
                                 ("stretch", 1)]),
    "walk": ("Walk and stretch", [("walk", 0), ("stretch", 4), ("stretch", 5), ("stretch", 2)]),
}

# Monday to Sunday. The same muscles never meet, also from Sunday to the next Monday.
PATTERNS = {
    2: ["full", None, None, "full_b", None, None, None],
    3: ["full", None, "walk", None, "full_b", None, None],
    4: ["push", "legs", None, "pull", None, "walk", None],
    5: ["legs", "pull", "push", None, "legs_b", "walk", None],
    6: ["legs", "push", "pull", "legs_b", "push_b", "walk", None],
}


@dataclass
class Item:
    exercise: Exercise
    sets: int | None = None
    reps: int | None = None
    seconds: int | None = None
    minutes: int | None = None

    @property
    def total_seconds(self) -> int:
        if self.minutes:
            return self.minutes * 60
        if self.exercise.kind == "mobility":
            return self.sets * self.seconds
        work = self.seconds or self.reps * SECONDS_PER_REP
        return SETUP_SECONDS + self.sets * (work + REST_SECONDS)


@dataclass
class Day:
    kind: str = "rest"
    title: str = "Rest day"
    pose: str = "rest"
    minutes: int = 0
    items: list[Item] = field(default_factory=list)


def plan_week(library: Mapping[str, Exercise], place: str, level: str, days: int, step: int = 0) -> list[Day]:
    """Seven days, Monday first."""
    return [_day(library, name, place, level, min(step, MAX_STEP)) if name else Day()
            for name in PATTERNS[days]]


def _day(library: Mapping[str, Exercise], session: str, place: str, level: str, step: int) -> Day:
    title, slots = SESSIONS[session]
    chosen: list[Exercise] = []
    for pool, n in slots:
        options = _options(library, pool, place, level)
        if options and options[n % len(options)] not in chosen:
            chosen.append(options[n % len(options)])
    strength = [e for e in chosen if e.kind == "strength"][:MOST_STRENGTH_ITEMS]
    items = [_item(e, session, level, step) for e in chosen if e.kind != "strength" or e in strength]
    if session == "pull" and place == "home":
        title = "Back and core day"  # there is nothing to pull on without equipment
    if session != "walk":
        title += " at the gym" if place == "gym" else " at home"
    total = sum(i.total_seconds for i in items)
    return Day("workout", title, (strength or chosen)[0].pose, -(-total // 300) * 5, items)


def _options(library: Mapping[str, Exercise], pool: str, place: str, level: str) -> list[Exercise]:
    """Allowed exercises: the user's own level first, then those that use the equipment they have."""
    allowed = [e for e in (library[i] for i in POOLS[pool])
               if place in e.places and e.level in ("beginner", level)]
    return sorted(allowed, key=lambda e: (e.level != level, e.equipment == "none"))


def _item(e: Exercise, session: str, level: str, step: int) -> Item:
    beginner = level == "beginner"
    if e.kind == "cardio":
        base = 10 if session != "walk" else 20 if beginner else 30
        return Item(e, minutes=base + 2 * step)
    if e.id in POOLS["warm-up"]:
        return Item(e, minutes=WARM_UP_MINUTES)
    if e.kind == "mobility":
        return Item(e, sets=1, seconds=STRETCH_SECONDS)
    sets = 3 if beginner else 4
    if e.id in HELD:
        return Item(e, sets=sets, seconds=(20 if beginner else 30) + 5 * step)
    return Item(e, sets=sets, reps=10 + step)
