from itertools import pairwise, product

import pytest

from app.exercise.planner import MAX_STEP, POOLS, plan_week
from app.exercise.seed import read
from app.models import Exercise

LIBRARY = {r["id"]: Exercise(**{k: v for k, v in r.items() if k not in ("source_id", "ours")}) for r in read()}
PLACES, LEVELS = ("home", "home_equipment", "gym"), ("beginner", "intermediate")
ALL = list(product(PLACES, LEVELS, range(2, 7)))


def week(place="home", level="beginner", days=4, step=0):
    return plan_week(LIBRARY, place, level, days, step)


def strength(day):
    return [i for i in day.items if i.exercise.kind == "strength"]


@pytest.mark.parametrize(("place", "level", "days"), ALL)
def test_week_follows_the_rules(place, level, days):
    w = week(place, level, days)
    assert len(w) == 7
    assert sum(d.kind == "workout" for d in w) == days
    assert any(d.kind == "rest" and not d.items for d in w)
    items = [i for d in w for i in d.items]
    assert all(place in i.exercise.places for i in items)
    if level == "beginner":
        assert all(i.exercise.level == "beginner" for i in items)
    assert any(i.exercise.kind == "cardio" and i.exercise.pose == "walk" for i in items)
    assert sum(bool(strength(d)) for d in w) >= 2


@pytest.mark.parametrize(("place", "level", "days"), ALL)
def test_no_main_muscle_two_days_in_a_row(place, level, days):
    """Core work is small and may repeat. Sunday is followed by next Monday."""
    w = week(place, level, days)
    muscles = [{i.exercise.muscle for i in strength(d)} - {"core"} for d in [*w, w[0]]]
    assert all(not (a & b) for a, b in pairwise(muscles))


@pytest.mark.parametrize(("place", "level", "days"), ALL)
def test_workouts_are_believable(place, level, days):
    for d in week(place, level, days):
        if d.kind == "rest":
            assert (d.minutes, d.pose, d.title) == (0, "rest", "Rest day")
            continue
        assert d.minutes % 5 == 0 and 15 <= d.minutes <= 60
        ids = [i.exercise.id for i in d.items]
        assert len(ids) == len(set(ids))
        assert not strength(d) or 3 <= len(strength(d)) <= 4
        assert d.pose in {i.exercise.pose for i in d.items}


def test_minutes_are_the_sum_of_the_items():
    push = week()[0]
    assert push.title == "Push day at home"
    # Warm-up 5, two exercises of 3 x (10 x 4 s + 60 s rest) + 1 min each = 12,
    # plank 3 x (20 s + 60 s) + 1 min = 5, stretch 1. Total 23, shown as 25.
    assert [(i.sets, i.reps, i.seconds, i.minutes) for i in push.items] == [
        (None, None, None, 5), (3, 10, None, None), (3, 10, None, None), (3, None, 20, None),
        (1, None, 60, None)]
    assert push.minutes == 25


def test_titles_name_the_place():
    assert week("gym")[0].title == "Push day at the gym"
    assert week("home_equipment")[0].title == "Push day at home"
    assert week()[3].title == "Back and core day at home"
    assert week("gym")[3].title == "Pull day at the gym"
    assert week()[5].title == "Walk and stretch"


def test_a_step_up_is_small_and_has_a_limit():
    def amounts(step):
        return [(i.sets, i.reps, i.seconds, i.minutes) for d in week(step=step) for i in d.items]

    changes = {(b[1] - a[1] if a[1] else 0, b[2] - a[2] if a[2] else 0, b[3] - a[3] if a[3] else 0)
               for a, b in zip(amounts(0), amounts(1), strict=True)}
    assert changes == {(1, 0, 0), (0, 5, 0), (0, 0, 2), (0, 0, 0)}  # warm-up and stretches stay
    assert amounts(MAX_STEP) == amounts(MAX_STEP + 3)


def test_every_exercise_is_used_and_every_pool_entry_exists():
    pooled = {i for ids in POOLS.values() for i in ids}
    assert pooled == set(LIBRARY)
    used = {i.exercise.id for p, lv, n in ALL for d in week(p, lv, n) for i in d.items}
    assert set(LIBRARY) - used == set()
