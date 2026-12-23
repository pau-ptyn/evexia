import re

from sqlalchemy import func, select

from app.exercise.seed import load, read
from app.models import Exercise

POSES = {"push", "press", "pull", "squat", "hinge", "lunge", "core", "walk", "stretch", "rest"}
RISKY = re.compile(r"behind.the.neck|good morning|upright row|\bclean\b|snatch|jerk", re.IGNORECASE)


def test_about_sixty_exercises_with_unique_ids():
    rows = read()
    assert 55 <= len(rows) <= 70
    assert len({r["id"] for r in rows}) == len(rows)


def test_every_exercise_is_complete():
    for r in read():
        assert r["places"] and set(r["places"]) <= {"home", "home_equipment", "gym"}, r["id"]
        assert r["level"] in {"beginner", "intermediate"}, r["id"]
        assert r["kind"] in {"strength", "cardio", "mobility"}, r["id"]
        assert r["pose"] in POSES, r["id"]
        assert r["source_id"] or r["ours"], r["id"]
        assert "home" not in r["places"] or r["equipment"] == "none", r["id"]


def test_a_lying_exercise_is_not_drawn_standing():
    # The pose is also the picture of the whole day when this exercise comes first.
    assert next(r for r in read() if r["id"] == "superman")["pose"] == "core"


def test_steps_are_short_sentences_and_nothing_is_risky():
    for r in read():
        assert 2 <= len(r["steps"]) <= 4, r["id"]
        for s in r["steps"]:
            assert s.endswith(".") and len(s) <= 120, (r["id"], s)
        assert not RISKY.search(" ".join([r["name"], *r["steps"]])), r["id"]


def test_seed_can_run_again_and_updates_text(db):
    load(db)
    db.get(Exercise, "push-up").name = "Old name"
    db.commit()
    load(db)
    db.expire_all()
    assert db.get(Exercise, "push-up").name == "Push-up"
    assert db.scalar(select(func.count()).select_from(Exercise)) == len(read())
