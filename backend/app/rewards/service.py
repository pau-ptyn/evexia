"""Requests for a reward. The owner decides and pays by hand: nothing here sends money."""

import logging
from datetime import UTC, datetime, time
from uuid import UUID

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import clock
from app import db as database
from app.ai import photo
from app.auth.service import terms_ok
from app.config import settings
from app.errors import ApiError
from app.models import RewardRequest, User
from app.rewards import mail, points

log = logging.getLogger(__name__)

REWARDS = {50: 500, 100: 1000, 200: 2000}  # pesos: points
PROOF_DAYS = 28
OWNER_LIST = 50
DAY_LIMIT = 5  # each request sends the owner an email
COUNTS = ("asked", "paid")  # these use points and the money of the month

NO_OWNER = "Rewards are not open yet."
REQUEST_OPEN = "You already have an open request. Please wait for the answer, or remove it."
DAY_FULL = "You asked many times today. Please try again tomorrow."
MONTH_FULL = "The rewards for this month are used up. You can ask again next month."


def _owner_email() -> str:
    return settings().owner_email.strip().lower()


def is_owner_email(email: str) -> bool:
    owner = _owner_email()
    return bool(owner) and email.strip().lower() == owner


def is_owner(user: User) -> bool:
    return not user.is_demo and is_owner_email(user.email)


# The person's own points and requests


def overview(db: Session, user: User) -> dict:
    s = points.summary(db, user)
    spent = _spent(db, user)
    available = max(0, s.earned - spent)
    why_not = _why_not(db, user)
    mine = db.scalars(select(RewardRequest).where(RewardRequest.user_id == user.id)
                      .order_by(RewardRequest.asked_at.desc(), RewardRequest.id))
    return {
        "points": {"earned": s.earned, "spent": spent, "available": available,
                   "today": s.today, "week": {"total": s.week_total}},
        "rules": points.RULES,
        "badges": s.badges,
        "rewards": [{"pesos": pesos, "points": need, "enough": available >= need} for pesos, need in REWARDS.items()],
        "can_request": why_not is None,
        "why_not": why_not,
        "requests": [request_out(r) for r in mine],
    }


def _why_not(db: Session, user: User) -> str | None:
    if user.is_demo:
        return "This is a sample account, so it cannot ask for a reward."
    if not _owner_email():
        return NO_OWNER
    if not terms_ok(user):
        return "Please read and agree to the new terms first."
    if _has_open(db, user):
        return REQUEST_OPEN
    if _asked_today(db, user) >= DAY_LIMIT:
        return DAY_FULL
    if _left_this_month(db) < min(REWARDS):
        return MONTH_FULL
    return None


def _spent(db: Session, user: User) -> int:
    return db.scalar(select(func.coalesce(func.sum(RewardRequest.points), 0)).where(
        RewardRequest.user_id == user.id, RewardRequest.status.in_(COUNTS)))


def _has_open(db: Session, user: User) -> bool:
    return db.scalar(select(RewardRequest.id).where(
        RewardRequest.user_id == user.id, RewardRequest.status == "asked")) is not None


def _asked_today(db: Session, user: User) -> int:
    start = datetime.combine(clock.today(), time(), clock.MANILA)
    return db.scalar(select(func.count()).select_from(RewardRequest).where(
        RewardRequest.user_id == user.id, RewardRequest.asked_at >= start))


def _left_this_month(db: Session) -> int:
    """Pesos, for the whole app."""
    first = datetime.combine(clock.today().replace(day=1), time(), clock.MANILA)
    used = db.scalar(select(func.coalesce(func.sum(RewardRequest.pesos), 0)).where(
        RewardRequest.asked_at >= first, RewardRequest.status.in_(COUNTS)))
    return settings().rewards_month_pesos - used


def ask(db: Session, user: User, client_id: UUID, pesos: int, picture: bytes) -> tuple[dict, UUID | None]:
    """The request, and its id when it is new. The same client_id gives the request that was saved first."""
    if first := _same(db, user, client_id):
        return first, None
    try:
        _check(db, user, pesos)  # before the slow work on the picture
    except ApiError:
        if first := _same(db, user, client_id):  # a second tap: the first one was saved just now
            return first, None
        raise
    db.commit()  # gives the connection back while the picture is made smaller
    qr = photo.clean(picture)

    # One new request at a time in the whole app, so requests at once cannot pass a limit together.
    db.execute(select(func.pg_advisory_xact_lock(func.hashtextextended("reward_requests", 0))))
    if first := _same(db, user, client_id):
        db.commit()
        return first, None
    proof = _check(db, user, pesos)
    request = RewardRequest(user_id=user.id, client_id=client_id, pesos=pesos, points=REWARDS[pesos],
                            status="asked", asked_at=clock.now(), proof=proof, qr=qr)
    db.add(request)
    try:
        db.commit()
    except IntegrityError:  # the account was deleted at the same moment
        db.rollback()
        raise ApiError(401, "not_signed_in", "Please log in.") from None
    return request_out(request), request.id


def _same(db: Session, user: User, client_id: UUID) -> dict | None:
    found = db.scalar(select(RewardRequest).where(
        RewardRequest.user_id == user.id, RewardRequest.client_id == client_id))
    return request_out(found) if found else None


def _check(db: Session, user: User, pesos: int) -> dict:
    """Raises when a limit is reached. Returns the proof for the owner."""
    if not _owner_email():
        raise ApiError(409, "no_owner", NO_OWNER)
    if _has_open(db, user):
        raise ApiError(409, "request_open", REQUEST_OPEN)
    if _asked_today(db, user) >= DAY_LIMIT:
        raise ApiError(409, "too_many_requests", DAY_FULL)
    s, spent = points.summary(db, user), _spent(db, user)
    if s.earned - spent < REWARDS[pesos]:
        raise ApiError(409, "not_enough_points", "You do not have enough points for this reward yet.")
    left = _left_this_month(db)
    if pesos > left:
        raise ApiError(409, "month_full", MONTH_FULL if left < min(REWARDS) else
                       f"Only \u20b1{left} is left for this month. Please choose a smaller reward.")
    best = [d for d in reversed(s.days) if d.points > 0][:PROOF_DAYS]
    return {"earned": s.earned, "spent_before": spent, "days": [
        {"date": d.date.isoformat(), "steps": d.steps, "squats": d.squats, "push_ups": d.push_ups,
         "plank_seconds": d.plank_seconds, "points": d.points} for d in best]}


def cancel(db: Session, user: User, request_id: UUID) -> None:
    _close(db, "cancelled", None, ("asked",), RewardRequest.id == request_id, RewardRequest.user_id == user.id)


def _close(db: Session, status: str, note: str | None, before: tuple[str, ...], *which) -> None:
    """Also deletes the QR code. Only a request that is still in `before` changes, so two decisions cannot both win."""
    done = db.execute(update(RewardRequest).where(*which, RewardRequest.status.in_(before)).values(
        status=status, note=note, decided_at=clock.now(), qr=None))
    db.commit()
    if done.rowcount:
        return
    if db.scalar(select(RewardRequest.id).where(*which)) is None:
        raise ApiError(404, "request_not_found", "This request was not found.")
    raise ApiError(409, "already_decided", "This request is already closed.")


def request_out(r: RewardRequest) -> dict:
    return {"id": r.id, "pesos": r.pesos, "points": r.points, "status": r.status, "asked_at": _utc(r.asked_at),
            "decided_at": _utc(r.decided_at), "note": r.note}


def _utc(at: datetime | None) -> datetime | None:
    return at and at.astimezone(UTC)


# The owner


def _owner_rows(db: Session, *which) -> list[dict]:
    rows = db.execute(select(RewardRequest, User.email, RewardRequest.qr.is_not(None)).join(
        User, User.id == RewardRequest.user_id).where(*which).order_by(
        RewardRequest.status != "asked", RewardRequest.asked_at.desc(), RewardRequest.id).limit(OWNER_LIST))
    return [request_out(r) | {"email": email, "proof": r.proof, "emailed_at": _utc(r.emailed_at), "has_qr": has_qr}
            for r, email, has_qr in rows]


def for_owner(db: Session) -> list[dict]:
    return _owner_rows(db)


def qr_code(db: Session, request_id: UUID) -> bytes:
    qr = db.scalar(select(RewardRequest.qr).where(RewardRequest.id == request_id))
    if qr is None:
        raise ApiError(404, "request_not_found", "There is no QR code for this request.")
    return qr


def decide(db: Session, request_id: UUID, decision: str, note: str | None) -> dict:
    # The person can remove the request just after the owner sent the money. The points are used all the same.
    before = ("asked", "cancelled") if decision == "paid" else ("asked",)
    _close(db, decision, note, before, RewardRequest.id == request_id)
    rows = _owner_rows(db, RewardRequest.id == request_id)
    if not rows:  # the account was deleted at the same moment
        raise ApiError(404, "request_not_found", "This request was not found.")
    return rows[0]


def tell_owner(request_id: UUID) -> None:
    """Runs after the answer is sent. No database connection is held while the email goes out."""
    try:
        with database.session() as db:
            row = db.execute(select(RewardRequest, User.email).join(User, User.id == RewardRequest.user_id).where(
                RewardRequest.id == request_id, RewardRequest.status == "asked",
                RewardRequest.emailed_at.is_(None))).first()
        if row is None or not mail.send_request(*row):
            return
        with database.session() as db:
            db.execute(update(RewardRequest).where(RewardRequest.id == request_id).values(emailed_at=clock.now()))
            db.commit()
    except Exception as e:  # noqa: BLE001 - only the kind: the full error could hold private values
        log.warning("reward email: %s", type(e).__name__)
