import hmac
import json

from fastapi import APIRouter, Depends, Request
from fastapi.concurrency import run_in_threadpool
from sqlalchemy.orm import Session

from app.config import settings
from app.deps import current_user, get_db, writable_user
from app.errors import ApiError
from app.models import User
from app.telegram import service

router = APIRouter(prefix="/telegram")


@router.get("")
def status(user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    return {"linked": service.is_linked(db, user), "available": service.available()}


@router.post("/link")
def link(user: User = Depends(writable_user), db: Session = Depends(get_db)) -> dict:
    url, expires_at = service.new_link(db, user)
    return {"url": url, "expires_at": expires_at}


@router.delete("", status_code=204)
def unlink(user: User = Depends(writable_user), db: Session = Depends(get_db)) -> None:
    service.unlink(db, user)


@router.post("/webhook")
async def webhook(request: Request, db: Session = Depends(get_db)) -> dict:
    given = request.headers.get("X-Telegram-Bot-Api-Secret-Token", "")
    secret = settings().telegram_webhook_secret
    if not secret or not hmac.compare_digest(given.encode(), secret.encode()):
        raise ApiError(403, "bad_secret", "Not allowed.")
    try:
        update = json.loads(await request.body())
    except ValueError:
        return {}
    return await run_in_threadpool(service.reply_to, db, update)
