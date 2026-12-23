from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, Request, Response
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel, Field, StringConstraints, ValidationError, ValidationInfo, field_validator
from sqlalchemy.orm import Session
from starlette.datastructures import UploadFile
from starlette.formparsers import MultiPartException

from app.activity.router import activity_user, activity_writer
from app.ai.photo import not_a_photo, too_big
from app.deps import current_user, get_db, writable_user
from app.errors import ApiError
from app.meals.upload import MAX_BODY, MemoryParser
from app.models import User
from app.rewards import service

router = APIRouter(prefix="/rewards")


def asker(user: User = Depends(activity_writer), db: Session = Depends(get_db)) -> User:
    db.commit()  # gives the connection back while a slow phone sends the picture
    return user


def owner(user: User = Depends(current_user)) -> User:
    if not service.is_owner(user):
        raise ApiError(404, "not_found", "This page was not found.")
    return user


class AskIn(BaseModel):
    client_id: UUID
    pesos: int

    @field_validator("pesos")
    @classmethod
    def a_reward(cls, pesos: int) -> int:
        if pesos not in service.REWARDS:
            raise ValueError("not a reward")
        return pesos


# Postgres cannot save the letter \x00.
Note = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200, pattern=r"^[^\x00]*$")]


class DecisionIn(BaseModel):
    decision: Literal["paid", "refused"]
    note: Note | None = Field(default=None, validate_default=True)

    @field_validator("note")
    @classmethod
    def refused_needs_a_reason(cls, note: str | None, info: ValidationInfo) -> str | None:
        if not note and info.data.get("decision") == "refused":
            raise ValueError("a reason is needed")
        return note or None


async def ask_form(request: Request) -> tuple[AskIn, bytes]:
    """Read in memory, like a food photo, so the QR code never reaches the disk."""
    async def limited():
        size = 0
        async for chunk in request.stream():
            size += len(chunk)
            if size > MAX_BODY:
                raise too_big()
            yield chunk

    if not request.headers.get("content-type", "").startswith("multipart/form-data"):
        raise not_a_photo()
    try:
        form = await MemoryParser(request.headers, limited(), max_files=1, max_fields=5).parse()
    except MultiPartException:
        raise not_a_photo() from None
    try:
        photo = form.get("photo")
        if not isinstance(photo, UploadFile):
            raise not_a_photo()
        try:
            asked = AskIn.model_validate({k: form[k] for k in ("client_id", "pesos") if k in form})
        except ValidationError as e:
            raise RequestValidationError(e.errors()) from None
        return asked, await photo.read()
    finally:
        await form.close()


@router.get("")
def overview(user: User = Depends(activity_user), db: Session = Depends(get_db)) -> dict:
    return service.overview(db, user)


# The user is checked before the picture is received.
@router.post("/requests", status_code=201)
def ask(later: BackgroundTasks, user: User = Depends(asker), form: tuple = Depends(ask_form),
        db: Session = Depends(get_db)) -> dict:
    asked, picture = form
    request, new = service.ask(db, user, asked.client_id, asked.pesos, picture)
    if new:
        later.add_task(service.tell_owner, new)
    return {"request": request}


@router.delete("/requests/{request_id}", status_code=204)
def cancel(request_id: UUID, user: User = Depends(writable_user), db: Session = Depends(get_db)) -> None:
    """Also for people who may not ask any more."""
    service.cancel(db, user, request_id)


@router.get("/owner")
def for_owner(_: User = Depends(owner), db: Session = Depends(get_db)) -> dict:
    return {"requests": service.for_owner(db)}


@router.get("/owner/{request_id}/qr")
def qr_code(request_id: UUID, _: User = Depends(owner), db: Session = Depends(get_db)) -> Response:
    return Response(service.qr_code(db, request_id), media_type="image/jpeg", headers={"Cache-Control": "no-store"})


@router.post("/owner/{request_id}")
def decide(request_id: UUID, body: DecisionIn, _: User = Depends(owner), db: Session = Depends(get_db)) -> dict:
    return {"request": service.decide(db, request_id, body.decision, body.note)}
