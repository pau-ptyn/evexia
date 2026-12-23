from datetime import date
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import AwareDatetime, BaseModel, Field, model_validator
from sqlalchemy.orm import Session

from app.activity import service
from app.deps import current_user, get_db, writable_user
from app.models import User

router = APIRouter(prefix="/activity")


def activity_user(user: User = Depends(current_user)) -> User:
    service.check_access(user)
    return user


def activity_writer(user: User = Depends(writable_user)) -> User:
    service.check_access(user)
    service.check_terms(user)
    return user


class StepsIn(BaseModel):
    date: date
    steps: int = Field(ge=0, le=100_000, strict=True)


class DaysIn(BaseModel):
    days: list[StepsIn] = Field(min_length=1, max_length=8)
    # The steps_deleted_at that the phone knew when it began to count these steps.
    deleted_at: AwareDatetime | None = None


class CheckIn(BaseModel):
    client_id: UUID
    exercise: Literal["squat", "push_up", "plank", "side_plank"]
    reps: int | None = Field(default=None, ge=1, le=500, strict=True)
    seconds: int = Field(ge=1, le=3600, strict=True)

    @model_validator(mode="after")
    def reps_fit(self):
        """A plank is held still: it has a time and no reps."""
        if (self.exercise in ("plank", "side_plank")) != (self.reps is None):
            raise ValueError("Reps are needed for squats and push-ups, and not used for planks.")
        return self


@router.get("/week/{monday}")
def week(monday: date, user: User = Depends(activity_user), db: Session = Depends(get_db)) -> dict:
    return {"days": service.week(db, user, monday)}


@router.put("/steps")
def steps(body: DaysIn, user: User = Depends(activity_writer), db: Session = Depends(get_db)) -> dict:
    return {"days": service.save_steps(db, user, [(d.date, d.steps) for d in body.days], body.deleted_at)}


@router.delete("/steps", status_code=204)
def remove_steps(user: User = Depends(writable_user), db: Session = Depends(get_db)) -> None:
    """Also for people who may not see steps any more."""
    service.remove_steps(db, user)


@router.post("/checks", status_code=201)
def add_check(body: CheckIn, user: User = Depends(activity_writer), db: Session = Depends(get_db)) -> dict:
    return service.add_check(db, user, body.client_id, body.exercise, body.reps, body.seconds)


@router.delete("/checks/{check_id}", status_code=204)
def remove_check(check_id: UUID, user: User = Depends(writable_user), db: Session = Depends(get_db)) -> None:
    """Also for people who may not see checks any more."""
    service.remove_check(db, user, check_id)
