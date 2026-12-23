"""Export and delete, with a row in every table that belongs to a user."""

import uuid
from datetime import date

import pytest
from sqlalchemy import func, select

from app import clock
from app.auth import service
from app.models import (
    AiUsage,
    Base,
    Exercise,
    ExerciseCheck,
    JobRun,
    Meal,
    MealItem,
    PlanDay,
    PlanItem,
    PlanWeek,
    Profile,
    Report,
    RewardRequest,
    StepDay,
    Target,
    TelegramLink,
    User,
    WeighIn,
)
from tests.auth.conftest import PASSWORD

DAY = date(2026, 12, 21)
SECRET_TABLES = {"sessions", "reset_links"}


def user_tables() -> set[str]:
    """Every table that leads to users through its foreign keys."""
    found = {"users"}
    while more := {t.name for t in Base.metadata.tables.values()
                   if {fk.column.table.name for fk in t.foreign_keys} & found} - found:
        found |= more
    return found - {"users"}


def counts(db) -> dict[str, int]:
    return {n: db.scalar(select(func.count()).select_from(Base.metadata.tables[n])) for n in user_tables()}


@pytest.fixture
def full_account(db, signup):
    db.add(Exercise(id="squat", name="Squat", places=[], equipment="", muscle="legs", level="beginner",
                    kind="strength", pose="squat", steps=[]))
    db.commit()

    def new(email: str):
        client, _ = signup(email)
        uid = db.scalar(select(User.id).where(User.email == email))
        service.create_reset_link(db, email)
        db.add_all([
            Profile(user_id=uid, goal="lose", start_kg=70, goal_kg=65, height_cm=170, birth_date=date(1998, 1, 1),
                    sex="male", activity="light", place="home", days_per_week=3, level="beginner"),
            Target(user_id=uid, starts_on=DAY, mode="lose", kcal=2000, kcal_low=1900, kcal_high=2100,
                   maintenance_kcal=2300, reason="Test"),
            WeighIn(user_id=uid, date=DAY, kg=70),
            Meal(user_id=uid, client_id=uuid.uuid4(), date=DAY, method="search", items=[MealItem(
                position=0, name="Rice", source_label="USDA", grams_low=1, grams_high=1, kcal_low=1, kcal_high=1,
                protein_low=0, protein_high=0, carbs_low=0, carbs_high=0, fat_low=0, fat_high=0)]),
            PlanWeek(user_id=uid, monday=DAY, days=[PlanDay(
                date=DAY, kind="workout", title="Legs", pose="squat",
                items=[PlanItem(position=0, exercise_id="squat", sets=2, reps=8)])]),
            TelegramLink(user_id=uid, chat_id=email, code_hash=f"secret {email}", linked_at=clock.now()),
            Report(user_id=uid, monday=DAY, body={"text": "Good week"}),
            JobRun(job="morning", user_id=uid, run_date=DAY, status="sent"),
            AiUsage(user_id=uid, date=DAY, count=1),
            StepDay(user_id=uid, date=DAY, steps=4000),
            ExerciseCheck(user_id=uid, client_id=uuid.uuid4(), date=DAY, exercise="squat", reps=10, seconds=40,
                          at=clock.now()),
            RewardRequest(user_id=uid, client_id=uuid.uuid4(), pesos=50, points=500, proof={"earned": 500},
                          qr=b"picture"),
        ])
        db.commit()
        return client

    return new


def test_export_has_everything_but_secrets(full_account):
    ana = full_account("ana@example.com")
    full_account("ben@example.com")
    r = ana.get("/api/auth/export")
    data = r.json()
    assert data["account"]["email"] == "ana@example.com"
    # Every account column but the password and code hashes, so a new one is not forgotten.
    columns = {c.name for c in User.__table__.columns}
    assert columns - set(data["account"]) == {"is_demo"} | {c for c in columns if c.endswith("_hash")}
    assert set(data) == {"account"} | user_tables() - SECRET_TABLES
    assert all(len(rows) == 1 for name, rows in data.items() if name != "account")
    assert data["weigh_ins"][0]["kg"] == 70
    assert not any(s in r.text for s in ("hash", "argon2", "secret", "ben@example.com"))


def test_delete_removes_only_that_user(db, full_account):
    ana, ben = full_account("ana@example.com"), full_account("ben@example.com")
    assert set(counts(db).values()) == {2}

    r = ana.request("DELETE", "/api/auth/me", json={"password": "wrong password"})
    assert (r.status_code, r.json()["error"]["code"]) == (403, "wrong_password")
    assert set(counts(db).values()) == {2}

    r = ana.request("DELETE", "/api/auth/me", json={"password": PASSWORD})
    assert r.status_code == 204
    assert "evexia_session" not in ana.cookies
    assert set(counts(db).values()) == {1}
    assert db.scalars(select(User.email)).all() == ["ben@example.com"]
    assert db.scalar(select(func.count()).select_from(Base.metadata.tables["login_attempts"])) == 0
    assert ben.get("/api/auth/me").status_code == 200


def test_delete_password_guesses_are_limited(signup):
    client, _ = signup()
    for _ in range(5):
        client.request("DELETE", "/api/auth/me", json={"password": "wrong password"})
    assert client.request("DELETE", "/api/auth/me", json={"password": PASSWORD}).status_code == 429
