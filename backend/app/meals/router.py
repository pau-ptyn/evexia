from datetime import date
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field, StringConstraints, model_validator
from sqlalchemy.orm import Session

from app.ai.reader import MAX_TEXT, Reader, get_reader
from app.deps import current_user, get_db, writable_user
from app.meals import service
from app.meals.upload import photo_form
from app.models import User

router = APIRouter(prefix="/meals")


def food_user(user: User = Depends(current_user)) -> User:
    service.check_access(user)
    return user


def food_writer(user: User = Depends(writable_user)) -> User:
    service.check_access(user)
    return user


def ai_user(user: User = Depends(food_writer)) -> User:
    service.check_consent(user)
    return user


Grams = Annotated[float, Field(gt=0, le=5000, allow_inf_nan=False)]


class ItemIn(BaseModel):
    food_id: int = Field(ge=1, lt=2**31)
    grams_low: Grams
    grams_high: Grams

    @model_validator(mode="after")
    def in_order(self):
        if self.grams_low > self.grams_high:
            raise ValueError("grams_low is above grams_high")
        return self


class SavedItemIn(ItemIn):
    confirmed: bool  # false only for an item marked "please check" that the user has not checked


class PreviewIn(BaseModel):
    items: list[ItemIn] = Field(min_length=1, max_length=30)


class MealIn(BaseModel):
    client_id: UUID
    date: date
    method: Literal["photo", "text", "search"]
    items: list[SavedItemIn] = Field(min_length=1, max_length=30)


class TextIn(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=MAX_TEXT)]


# The user is checked before the photo is received.
@router.post("/read-photo")
def read_photo(user: User = Depends(ai_user), form: tuple = Depends(photo_form),
               db: Session = Depends(get_db), reader: Reader = Depends(get_reader)) -> dict:
    return service.read_photo(db, user, reader, *form)


@router.post("/read-text")
def read_text(body: TextIn, user: User = Depends(ai_user), db: Session = Depends(get_db),
              reader: Reader = Depends(get_reader)) -> dict:
    return service.read_text(db, user, reader, body.text)


@router.post("/preview")
def preview(body: PreviewIn, _: User = Depends(food_user), db: Session = Depends(get_db)) -> dict:
    return service.preview(db, body.items)


@router.post("", status_code=201)
def save(body: MealIn, user: User = Depends(food_writer), db: Session = Depends(get_db)) -> dict:
    meal = service.save(db, user, body.client_id, body.date, body.method, body.items)
    return {"meal": service.meal_out(meal)}


@router.get("")
def day(date: date, user: User = Depends(food_user), db: Session = Depends(get_db)) -> dict:
    return {"meals": [service.meal_out(m) for m in service.meals_on(db, user, date)],
            "total": service.nutrition_out(service.day_total(db, user, date))}


@router.delete("/{meal_id}", status_code=204)
def remove(meal_id: UUID, user: User = Depends(food_writer), db: Session = Depends(get_db)) -> None:
    service.remove(db, user, meal_id)
