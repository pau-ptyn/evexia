import uuid
from datetime import date, datetime

from pgvector.sqlalchemy import Vector
from sqlalchemy import CheckConstraint, ForeignKey, Index, MetaData, String, UniqueConstraint, func, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship
from sqlalchemy.types import DateTime

EMBEDDING_SIZE = 768


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention={
        "ix": "ix_%(column_0_label)s", "uq": "uq_%(table_name)s_%(column_0_N_name)s",
        "ck": "ck_%(table_name)s_%(constraint_name)s", "fk": "fk_%(table_name)s_%(column_0_name)s",
        "pk": "pk_%(table_name)s",
    })
    type_annotation_map = {datetime: DateTime(timezone=True), dict: JSONB, list: JSONB}


def _id() -> Mapped[uuid.UUID]:
    return mapped_column(primary_key=True, default=uuid.uuid4)


def _user() -> Mapped[uuid.UUID]:
    return mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)


# Accounts


class User(Base):
    __tablename__ = "users"
    id: Mapped[uuid.UUID] = _id()
    email: Mapped[str] = mapped_column(String(320), unique=True)  # stored in lower case
    password_hash: Mapped[str]
    recovery_hash: Mapped[str | None]
    is_demo: Mapped[bool] = mapped_column(default=False)
    ai_consent_at: Mapped[datetime | None]
    terms_version: Mapped[str | None]  # empty only for the sample account
    terms_accepted_at: Mapped[datetime | None]
    steps_deleted_at: Mapped[datetime | None]  # a phone may only send steps that it counted after this
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    profile: Mapped["Profile | None"] = relationship(back_populates="user", passive_deletes=True)


class UserSession(Base):
    __tablename__ = "sessions"
    token_hash: Mapped[str] = mapped_column(primary_key=True)
    user_id: Mapped[uuid.UUID] = _user()
    expires_at: Mapped[datetime]


class Invite(Base):
    __tablename__ = "invites"
    code_hash: Mapped[str] = mapped_column(primary_key=True)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    used_at: Mapped[datetime | None]


class ResetLink(Base):
    __tablename__ = "reset_links"
    token_hash: Mapped[str] = mapped_column(primary_key=True)
    user_id: Mapped[uuid.UUID] = _user()
    expires_at: Mapped[datetime]
    used_at: Mapped[datetime | None]


class LoginAttempt(Base):
    __tablename__ = "login_attempts"
    id: Mapped[int] = mapped_column(primary_key=True)
    key_hash: Mapped[str] = mapped_column(index=True)  # hash of the email
    at: Mapped[datetime] = mapped_column(server_default=func.now())


# Health


class Profile(Base):
    __tablename__ = "profiles"
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    goal: Mapped[str]  # gain, lose or maintain
    start_kg: Mapped[float]
    goal_kg: Mapped[float]
    height_cm: Mapped[float]
    birth_date: Mapped[date]
    sex: Mapped[str]  # male or female, used only by the calorie formula
    activity: Mapped[str]
    place: Mapped[str]
    days_per_week: Mapped[int]
    level: Mapped[str]
    pregnant_or_breastfeeding: Mapped[bool] = mapped_column(default=False)
    eating_disorder: Mapped[bool] = mapped_column(default=False)
    kidney_disease: Mapped[bool] = mapped_column(default=False)
    other_condition: Mapped[bool] = mapped_column(default=False)
    doctor_ok: Mapped[bool] = mapped_column(default=False)
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now(), onupdate=func.now())
    user: Mapped[User] = relationship(back_populates="profile")


class Target(Base):
    __tablename__ = "targets"
    id: Mapped[uuid.UUID] = _id()
    user_id: Mapped[uuid.UUID] = _user()
    starts_on: Mapped[date]
    ended: Mapped[bool] = mapped_column(default=False)  # true once a safety rule removes it
    mode: Mapped[str]  # gain, lose or maintain
    kcal: Mapped[int]
    kcal_low: Mapped[int]
    kcal_high: Mapped[int]
    maintenance_kcal: Mapped[int]
    protein_g: Mapped[int | None]
    reason: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    __table_args__ = (Index("ix_targets_user_start", "user_id", "starts_on"),)


class WeighIn(Base):
    __tablename__ = "weigh_ins"
    id: Mapped[uuid.UUID] = _id()
    user_id: Mapped[uuid.UUID] = _user()
    date: Mapped[date]
    kg: Mapped[float]
    __table_args__ = (UniqueConstraint("user_id", "date"), CheckConstraint("kg > 20 AND kg < 400", name="kg"))


# Food. Nutrition values are per 100 g.


class Food(Base):
    __tablename__ = "foods"
    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(unique=True)
    name: Mapped[str]
    source: Mapped[str]  # usda or recipe
    source_id: Mapped[str]
    source_label: Mapped[str]
    kcal: Mapped[float]
    protein: Mapped[float]
    carbs: Mapped[float]
    fat: Mapped[float]
    mixed: Mapped[bool] = mapped_column(default=False)  # a mixed or sauced dish
    aliases: Mapped[list] = mapped_column(default=list)  # ["kanin", ...]
    portions: Mapped[list] = mapped_column(default=list)  # [{"label": "1 cup", "grams": 158}]
    embedding: Mapped[list | None] = mapped_column(Vector(EMBEDDING_SIZE))


class Meal(Base):
    __tablename__ = "meals"
    id: Mapped[uuid.UUID] = _id()
    user_id: Mapped[uuid.UUID] = _user()
    client_id: Mapped[uuid.UUID]
    date: Mapped[date]
    method: Mapped[str]  # photo, text or search
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    items: Mapped[list["MealItem"]] = relationship(
        back_populates="meal", cascade="all, delete-orphan", passive_deletes=True, order_by="MealItem.position")
    __table_args__ = (UniqueConstraint("user_id", "client_id"), Index("ix_meals_user_date", "user_id", "date"))


class MealItem(Base):
    """Nutrition is copied here so later food table changes do not change history."""

    __tablename__ = "meal_items"
    id: Mapped[uuid.UUID] = _id()
    meal_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("meals.id", ondelete="CASCADE"), index=True)
    position: Mapped[int]
    food_id: Mapped[int | None] = mapped_column(ForeignKey("foods.id", ondelete="SET NULL"))
    name: Mapped[str]
    source_label: Mapped[str]
    grams_low: Mapped[float]
    grams_high: Mapped[float]
    kcal_low: Mapped[float]
    kcal_high: Mapped[float]
    protein_low: Mapped[float]
    protein_high: Mapped[float]
    carbs_low: Mapped[float]
    carbs_high: Mapped[float]
    fat_low: Mapped[float]
    fat_high: Mapped[float]
    meal: Mapped[Meal] = relationship(back_populates="items")


class AiUsage(Base):
    """Scans per day. The row with user_id empty counts the whole app."""

    __tablename__ = "ai_usage"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    date: Mapped[date]
    count: Mapped[int] = mapped_column(default=0)
    __table_args__ = (UniqueConstraint("user_id", "date", postgresql_nulls_not_distinct=True),)


# Exercise


class Exercise(Base):
    __tablename__ = "exercises"
    id: Mapped[str] = mapped_column(primary_key=True)
    name: Mapped[str]
    places: Mapped[list]  # home, home_equipment, gym
    equipment: Mapped[str]
    muscle: Mapped[str]
    level: Mapped[str]
    kind: Mapped[str]  # strength, cardio or mobility
    pose: Mapped[str]
    steps: Mapped[list]


class PlanWeek(Base):
    __tablename__ = "plan_weeks"
    id: Mapped[uuid.UUID] = _id()
    user_id: Mapped[uuid.UUID] = _user()
    monday: Mapped[date]
    step: Mapped[int] = mapped_column(default=0)  # how many small steps up so far
    days: Mapped[list["PlanDay"]] = relationship(
        back_populates="week", cascade="all, delete-orphan", passive_deletes=True, order_by="PlanDay.date")
    __table_args__ = (UniqueConstraint("user_id", "monday"),)


class PlanDay(Base):
    __tablename__ = "plan_days"
    id: Mapped[uuid.UUID] = _id()
    week_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("plan_weeks.id", ondelete="CASCADE"), index=True)
    date: Mapped[date]
    kind: Mapped[str]  # workout or rest
    title: Mapped[str]
    pose: Mapped[str]
    minutes: Mapped[int] = mapped_column(default=0)
    done_at: Mapped[datetime | None]
    week: Mapped[PlanWeek] = relationship(back_populates="days")
    items: Mapped[list["PlanItem"]] = relationship(
        cascade="all, delete-orphan", passive_deletes=True, order_by="PlanItem.position")
    __table_args__ = (UniqueConstraint("week_id", "date"),)


class PlanItem(Base):
    __tablename__ = "plan_items"
    id: Mapped[uuid.UUID] = _id()
    day_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("plan_days.id", ondelete="CASCADE"), index=True)
    position: Mapped[int]
    exercise_id: Mapped[str] = mapped_column(ForeignKey("exercises.id"))
    sets: Mapped[int | None]
    reps: Mapped[int | None]
    seconds: Mapped[int | None]
    minutes: Mapped[int | None]
    exercise: Mapped[Exercise] = relationship()


# Activity


class StepDay(Base):
    """Steps of one day, from the phone's own step sensor."""

    __tablename__ = "step_days"
    id: Mapped[uuid.UUID] = _id()
    user_id: Mapped[uuid.UUID] = _user()
    date: Mapped[date]
    steps: Mapped[int]
    __table_args__ = (UniqueConstraint("user_id", "date"),
                      CheckConstraint("steps BETWEEN 0 AND 100000", name="steps"))


class ExerciseCheck(Base):
    """What the camera counted. The video itself never leaves the phone."""

    __tablename__ = "exercise_checks"
    id: Mapped[uuid.UUID] = _id()
    user_id: Mapped[uuid.UUID] = _user()
    client_id: Mapped[uuid.UUID]
    date: Mapped[date]
    exercise: Mapped[str]  # squat, push_up, plank or side_plank
    reps: Mapped[int | None]  # empty for a plank, where only the time counts
    seconds: Mapped[int]
    at: Mapped[datetime]
    __table_args__ = (UniqueConstraint("user_id", "client_id"),
                      Index("ix_exercise_checks_user_date", "user_id", "date"),
                      CheckConstraint("reps BETWEEN 1 AND 500", name="reps"),
                      CheckConstraint("(exercise IN ('plank', 'side_plank')) = (reps IS NULL)", name="held"),
                      CheckConstraint("seconds BETWEEN 1 AND 3600", name="seconds"))


# Rewards. Points have no table: they are worked out from the steps and checks each time.


class RewardRequest(Base):
    """A person asks for pesos and the owner pays by hand. The app never sends money."""

    __tablename__ = "reward_requests"
    id: Mapped[uuid.UUID] = _id()
    user_id: Mapped[uuid.UUID] = _user()
    client_id: Mapped[uuid.UUID]
    pesos: Mapped[int]
    points: Mapped[int]
    status: Mapped[str] = mapped_column(default="asked")  # asked, paid, refused or cancelled
    asked_at: Mapped[datetime] = mapped_column(server_default=func.now(), index=True)
    decided_at: Mapped[datetime | None]
    note: Mapped[str | None] = mapped_column(String(200))  # the reason
    proof: Mapped[dict]  # what the points came from, as it was when they asked
    qr: Mapped[bytes | None] = mapped_column(deferred=True)  # kept only while the request is open
    emailed_at: Mapped[datetime | None]
    __table_args__ = (UniqueConstraint("user_id", "client_id"),
                      Index("uq_reward_requests_open", "user_id", unique=True,
                            postgresql_where=text("status = 'asked'")),
                      CheckConstraint("status IN ('asked', 'paid', 'refused', 'cancelled')", name="status"),
                      CheckConstraint("pesos IN (50, 100, 200)", name="pesos"),
                      CheckConstraint("points > 0", name="points"),
                      CheckConstraint("status = 'asked' OR qr IS NULL", name="qr"),
                      CheckConstraint("(status = 'asked') = (decided_at IS NULL)", name="decided"))


# Automation


class TelegramLink(Base):
    __tablename__ = "telegram_links"
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    chat_id: Mapped[str | None] = mapped_column(unique=True)
    code_hash: Mapped[str | None] = mapped_column(unique=True)
    code_expires_at: Mapped[datetime | None]
    linked_at: Mapped[datetime | None]


class Report(Base):
    __tablename__ = "reports"
    id: Mapped[uuid.UUID] = _id()
    user_id: Mapped[uuid.UUID] = _user()
    monday: Mapped[date]
    body: Mapped[dict]
    __table_args__ = (UniqueConstraint("user_id", "monday"),)


class JobRun(Base):
    __tablename__ = "job_runs"
    id: Mapped[uuid.UUID] = _id()
    job: Mapped[str]
    user_id: Mapped[uuid.UUID] = _user()
    run_date: Mapped[date]
    status: Mapped[str]  # started, sent, skipped or failed
    __table_args__ = (UniqueConstraint("job", "user_id", "run_date"),)
