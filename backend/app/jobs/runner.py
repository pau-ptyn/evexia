"""Shared by the three jobs: who to visit, sending each message at most once, and private logs."""

import logging
import time
import uuid
from collections import Counter
from collections.abc import Callable
from datetime import date

from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app import db as appdb
from app.config import settings
from app.models import JobRun, Profile, TelegramLink, User
from app.telegram import client
from app.telegram.service import unlink_chat

logger = logging.getLogger("app.jobs")

Send = Callable[[str, str], None]

CONNECT_WAITS = (5, 15)  # seconds before the second and third try, because the database may be waking up


def linked_users(db: Session) -> list[uuid.UUID]:
    return list(db.scalars(_users().join(TelegramLink).where(TelegramLink.chat_id.is_not(None))))


def all_users(db: Session) -> list[uuid.UUID]:
    return list(db.scalars(_users()))


def _users():
    return select(User.id).join(Profile).where(User.is_demo.is_(False)).order_by(User.id)


def run(job: str, on: date, users: list[uuid.UUID], message: Callable, db: Session, send: Send | None) -> Counter:
    """message(db, user, access) gives the text for one user, or None for no message."""
    counts = Counter()
    for user_id in users:
        try:
            counts[_visit(job, on, user_id, message, db, send)] += 1
        except Exception as e:  # noqa: BLE001 - one person's problem must not stop the others
            db.rollback()
            counts[f"error {type(e).__name__}"] += 1
    return counts


def _visit(job, on, user_id, message, db, send) -> str:
    from app.health import service as health

    db.expire_all()  # health answers may have changed since the job started
    user = db.get(User, user_id)
    if user is None:
        return "skipped"
    text = message(db, user, health.access(user.profile))
    db.commit()
    chat_id = db.scalar(select(TelegramLink.chat_id).where(TelegramLink.user_id == user_id))
    if not text or send is None or not chat_id or not _claim(db, job, user_id, on):
        return "skipped"
    try:
        send(chat_id, text)
    except client.Blocked:
        unlink_chat(db, chat_id)
        _finish(db, job, user_id, on, "failed")
        return "unlinked"
    except client.NotSent:
        _finish(db, job, user_id, on, "failed")
        return "failed"
    except client.Unknown:
        return "unknown"  # stays "started", so it is not sent again
    _finish(db, job, user_id, on, "sent")
    return "sent"


def _claim(db: Session, job: str, user_id: uuid.UUID, on: date) -> bool:
    """Saved before sending. If we crash while sending, "started" stays and blocks a second message."""
    claimed = db.scalar(insert(JobRun).values(job=job, user_id=user_id, run_date=on, status="started")
                        .on_conflict_do_update(index_elements=["job", "user_id", "run_date"],
                                               set_={"status": "started"}, where=JobRun.status == "failed")
                        .returning(JobRun.id))
    db.commit()
    return claimed is not None


def _finish(db: Session, job: str, user_id: uuid.UUID, on: date, status: str) -> None:
    db.execute(update(JobRun).where(JobRun.job == job, JobRun.user_id == user_id, JobRun.run_date == on)
               .values(status=status))
    db.commit()


def log(name: str, counts: Counter) -> None:
    logger.info("%s: %s", name, ", ".join(f"{k} {n}" for k, n in sorted(counts.items())) or "nobody to visit")


def _connect() -> Session:
    for wait in CONNECT_WAITS:
        try:
            return appdb.session()
        except OperationalError:
            time.sleep(wait)
    return appdb.session()


def main(name: str, job: Callable[[Session, Send | None], Counter]) -> None:
    """Ends with an error when someone was missed, so GitHub shows it. Running again is safe."""
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    try:
        with _connect() as db:
            counts = job(db, client.send if settings().telegram_bot_token else None)
    except Exception as e:  # noqa: BLE001 - the full error can hold private values
        logger.error("%s: stopped by %s", name, type(e).__name__)
        raise SystemExit(1) from None
    log(name, counts)
    if any(k in ("failed", "unknown") or k.startswith("error") for k in counts):
        raise SystemExit(1)
