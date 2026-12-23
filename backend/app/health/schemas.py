import datetime as dt
from typing import Annotated, Literal

from pydantic import BaseModel, Field

Kg = Annotated[float, Field(gt=20, lt=400)]  # the same limits as the weigh_ins table


class ProfileIn(BaseModel):
    """The health answers have no default, so a missing one is never read as "no"."""

    goal: Literal["gain", "lose", "maintain"]  # maintain is set by the weekly review
    current_kg: Kg
    goal_kg: Kg
    height_cm: float = Field(ge=100, le=250)
    birth_date: dt.date = Field(ge=dt.date(1900, 1, 1))
    sex: Literal["male", "female"]
    activity: Literal["sitting", "light", "moderate", "very_active"]
    place: Literal["home", "home_equipment", "gym"]
    days_per_week: int = Field(ge=2, le=6)
    level: Literal["beginner", "intermediate"]
    pregnant_or_breastfeeding: bool
    eating_disorder: bool
    kidney_disease: bool
    other_condition: bool
    doctor_ok: bool


class WeighInIn(BaseModel):
    date: dt.date
    kg: Kg
    confirmed: bool = False  # true after the user said a surprising weight is right


class AccessOut(BaseModel, from_attributes=True):
    calories: bool
    food_log: bool
    weight: bool
    plan: bool
    protein: bool
    activity: bool


class TargetOut(BaseModel, from_attributes=True):
    starts_on: dt.date
    mode: str
    kcal: int
    kcal_low: int
    kcal_high: int
    maintenance_kcal: int
    protein_g: int | None
    reason: str


class TargetPage(BaseModel):
    target: TargetOut | None
    access: AccessOut
    message: str | None


class ProfilePage(TargetPage):
    profile: ProfileIn | None


class WeighInOut(BaseModel, from_attributes=True):
    date: dt.date
    kg: float


class WeekOut(BaseModel):
    monday: dt.date
    average_kg: float
    count: int


class WeighInPage(BaseModel):
    items: list[WeighInOut]
    weekly: list[WeekOut]
