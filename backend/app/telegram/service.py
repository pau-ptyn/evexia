import hashlib
import secrets
from datetime import datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import clock
from app.config import settings
from app.errors import ApiError
from app.models import TelegramLink, User

CODE_LASTS = timedelta(minutes=15)

# The same words for everyone, because some health answers hide food, weight or exercise.
LINKED = "Your Telegram is linked to Evexia. The app settings show what we send you. Send /stop at any time to turn this off."
STOPPED = "Messages are off. You can link Telegram again in the app settings."
NO_CODE = "Hello. To link Telegram, open Evexia, go to Settings and choose Telegram."
BAD_CODE = "This link no longer works. Please make a new one in the app settings."
ALREADY = ("This chat is already linked to Evexia. To link another account, send /stop first, "
           "then make a new link in the app settings.")
CHAT_TAKEN = "This chat is already linked to another account. Send /stop first, then open the link again."


def available() -> bool:
    s = settings()
    return bool(s.telegram_bot_token and s.telegram_bot_name and s.telegram_webhook_secret)


def is_linked(db: Session, user: User) -> bool:
    return db.scalar(select(TelegramLink.chat_id).where(TelegramLink.user_id == user.id)) is not None


def _hash(code: str) -> str:
    return hashlib.sha256(code.encode(errors="replace")).hexdigest()


def new_link(db: Session, user: User) -> tuple[str, datetime]:
    if not available():
        raise ApiError(503, "telegram_off", "Telegram messages are not set up yet.")
    code, expires = secrets.token_urlsafe(24), clock.now() + CODE_LASTS
    values = dict(code_hash=_hash(code), code_expires_at=expires)
    db.execute(insert(TelegramLink).values(user_id=user.id, **values)
               .on_conflict_do_update(index_elements=["user_id"], set_=values))
    db.commit()
    return f"https://t.me/{settings().telegram_bot_name}?start={code}", expires


def unlink(db: Session, user: User) -> None:
    db.execute(delete(TelegramLink).where(TelegramLink.user_id == user.id))
    db.commit()


def unlink_chat(db: Session, chat_id: str) -> None:
    db.execute(delete(TelegramLink).where(TelegramLink.chat_id == chat_id))
    db.commit()


def reply_to(db: Session, update) -> dict:
    """Handle one Telegram update. The result is the webhook answer: a message to send, or nothing."""
    message = update.get("message") if isinstance(update, dict) else None
    chat = message.get("chat") if isinstance(message, dict) else None
    text = message.get("text") if isinstance(message, dict) else None
    # Private chats only: a report must never be posted in a group.
    if not isinstance(chat, dict) or not isinstance(text, str):
        return {}
    if chat.get("type") != "private" or not isinstance(chat.get("id"), int):
        return {}
    command, _, rest = text.strip().partition(" ")
    chat_id = str(chat["id"])
    if command == "/start":
        answer = _link_chat(db, chat_id, rest.strip())
    elif command == "/stop":
        unlink_chat(db, chat_id)
        answer = STOPPED
    else:
        return {}
    return {"method": "sendMessage", "chat_id": chat["id"], "text": answer}


def _link_chat(db: Session, chat_id: str, code: str) -> str:
    if not code:
        return NO_CODE
    link = db.scalar(select(TelegramLink).where(
        TelegramLink.code_hash == _hash(code), TelegramLink.code_expires_at > clock.now()
    ).with_for_update().execution_options(populate_existing=True))
    if link is None:
        # A double tap, or Telegram sending the same message again, comes here after the code was used.
        linked = db.scalar(select(TelegramLink.user_id).where(TelegramLink.chat_id == chat_id))
        return ALREADY if linked else BAD_CODE
    link.chat_id, link.linked_at = chat_id, clock.now()
    link.code_hash = link.code_expires_at = None
    try:
        db.commit()
    except IntegrityError:  # chat_id is unique
        db.rollback()
        return CHAT_TAKEN
    return LINKED
