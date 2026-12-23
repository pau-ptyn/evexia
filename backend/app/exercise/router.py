from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app import clock
from app.deps import current_user, get_db, writable_user
from app.exercise import service
from app.models import User

router = APIRouter()


class DoneIn(BaseModel):
    done: bool


class MoveIn(BaseModel):
    to: date


@router.get("/calendar")
def calendar(month: Annotated[str, Query(pattern=r"^20\d\d-(0[1-9]|1[0-2])$")],
             user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    return {"days": service.month(db, user, date.fromisoformat(f"{month}-01"))}


@router.get("/plan/{on}")
def plan(on: date, user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    return {"day": service.one_day(db, user, on)}


@router.post("/plan/{on}/done")
def done(on: date, body: DoneIn, user: User = Depends(writable_user), db: Session = Depends(get_db)) -> dict:
    return {"day": service.set_done(db, user, on, body.done)}


@router.post("/plan/{on}/move")
def move(on: date, body: MoveIn, user: User = Depends(writable_user), db: Session = Depends(get_db)) -> dict:
    return {"days": service.move(db, user, on, body.to)}


@router.get("/progress")
def progress(user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    return {"week": service.week_summary(db, user, clock.monday(clock.today())),
            "reports": service.reports(db, user)}
