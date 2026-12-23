"""Accounts. Tokens and codes are long and random, so a plain SHA-256 of them is safe to store."""

import hashlib
import hmac
import secrets
from datetime import timedelta

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import clock
from app.errors import ApiError
from app.models import (
    AiUsage,
    Invite,
    JobRun,
    LoginAttempt,
    Meal,
    MealItem,
    PlanDay,
    PlanItem,
    PlanWeek,
    Profile,
    Report,
    ResetLink,
    Target,
    TelegramLink,
    User,
    UserSession,
    WeighIn,
)

SESSION_DAYS = 30
DEMO_SESSION_DAYS = 1
RESET_MINUTES = 30
MAX_FAILURES = 5
FAILURE_WINDOW = timedelta(minutes=15)
DEMO_EMAIL = "demo@evexia.invalid"  # .invalid can never be a real address
CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no I, O, 0 or 1

# OWASP's 19 MiB setting: the library default of 64 MiB per login is heavy for a small free server.
_hasher = PasswordHasher(time_cost=2, memory_cost=19456, parallelism=1)
_unknown_user_hash = _hasher.hash(secrets.token_urlsafe())


def _hash(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def _new_code() -> str:
    """100 random bits as five groups of four letters."""
    return "-".join("".join(secrets.choice(CODE_LETTERS) for _ in range(4)) for _ in range(5))


def _hash_code(code: str) -> str:
    """Ignore case, spaces and dashes, because people type these codes."""
    return _hash("".join(c for c in code.upper() if c.isalnum()))


def _password_ok(password_hash: str, password: str) -> bool:
    try:
        return _hasher.verify(password_hash, password)
    except (VerificationError, InvalidHashError):
        return False


# Failed attempts


def _attempt_key(kind: str, email: str) -> str:
    return _hash(f"{kind}:{email}")


def _check_limit(db: Session, kind: str, email: str) -> None:
    """Raise 429 after too many failures. Holds a lock on the email until the transaction ends,
    so parallel guesses are counted and a login cannot slip past a password reset."""
    db.execute(select(func.pg_advisory_xact_lock(func.hashtextextended(_hash(email), 0))))
    since = clock.now() - FAILURE_WINDOW
    failures = db.scalar(select(func.count()).select_from(LoginAttempt).where(
        LoginAttempt.key_hash == _attempt_key(kind, email), LoginAttempt.at > since))
    if failures >= MAX_FAILURES:
        raise ApiError(429, "too_many_attempts", "Too many tries. Please wait 15 minutes and try again.")


def _record_failure(db: Session, kind: str, email: str) -> None:
    db.execute(delete(LoginAttempt).where(LoginAttempt.at <= clock.now() - FAILURE_WINDOW))
    db.add(LoginAttempt(key_hash=_attempt_key(kind, email), at=clock.now()))
    db.commit()


def _clear_failures(db: Session, email: str) -> None:
    keys = [_attempt_key(kind, email) for kind in ("login", "recover")]
    db.execute(delete(LoginAttempt).where(LoginAttempt.key_hash.in_(keys)))


# Sessions


def user_for_token(db: Session, token: str) -> User | None:
    return db.scalar(select(User).join(UserSession, UserSession.user_id == User.id).where(
        UserSession.token_hash == _hash(token), UserSession.expires_at > clock.now()))


def _start_session(db: Session, user: User) -> str:
    db.execute(delete(UserSession).where(
        UserSession.user_id == user.id, UserSession.expires_at <= clock.now()))
    token = secrets.token_urlsafe(32)
    days = DEMO_SESSION_DAYS if user.is_demo else SESSION_DAYS
    db.add(UserSession(token_hash=_hash(token), user_id=user.id, expires_at=clock.now() + timedelta(days=days)))
    return token


def logout(db: Session, token: str) -> None:
    db.execute(delete(UserSession).where(UserSession.token_hash == _hash(token)))
    db.commit()


# Sign up and log in


def create_invite(db: Session) -> str:
    code = _new_code()
    db.add(Invite(code_hash=_hash_code(code)))
    db.commit()
    return code


def signup(db: Session, email: str, password: str, invite_code: str) -> tuple[User, str, str]:
    """Return the user, a session token and the recovery code."""
    email = email.lower()
    used = db.execute(update(Invite).where(
        Invite.code_hash == _hash_code(invite_code), Invite.used_at.is_(None)).values(used_at=clock.now()))
    if not used.rowcount:
        raise ApiError(403, "bad_invite", "This invite code is wrong or already used.")
    recovery_code = _new_code()
    user = User(email=email, password_hash=_hasher.hash(password), recovery_hash=_hash_code(recovery_code))
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()  # also gives the invite back
        raise ApiError(409, "email_taken", "This email already has an account. Please log in.") from None
    token = _start_session(db, user)
    db.commit()
    return user, token, recovery_code


def login(db: Session, email: str, password: str) -> tuple[User, str]:
    email = email.lower()
    _check_limit(db, "login", email)
    user = db.scalar(select(User).where(User.email == email))
    # Checking a password for unknown emails too keeps the response time the same.
    if not _password_ok(user.password_hash if user else _unknown_user_hash, password):
        _record_failure(db, "login", email)
        raise ApiError(401, "login_failed", "The email or password is wrong.")
    _clear_failures(db, email)
    token = _start_session(db, user)
    db.commit()
    return user, token


def demo_login(db: Session) -> tuple[User, str]:
    user = db.scalar(select(User).where(User.email == DEMO_EMAIL))
    if user is None:
        raise ApiError(503, "demo_unavailable", "The sample account is not ready yet.")
    token = _start_session(db, user)
    db.commit()
    return user, token


def create_demo_user(db: Session) -> bool:
    """Return False if the demo user is already there."""
    if db.scalar(select(User.id).where(User.email == DEMO_EMAIL)):
        return False
    db.add(User(email=DEMO_EMAIL, password_hash="!", is_demo=True))  # "!" matches no password
    db.commit()
    return True


# Recovery


def _replace_password(db: Session, user: User, password: str) -> tuple[User, str, str]:
    """Also ends every session and makes a new recovery code."""
    recovery_code = _new_code()
    user.password_hash = _hasher.hash(password)
    user.recovery_hash = _hash_code(recovery_code)
    db.execute(delete(UserSession).where(UserSession.user_id == user.id))
    db.execute(delete(ResetLink).where(ResetLink.user_id == user.id))
    _clear_failures(db, user.email)
    token = _start_session(db, user)
    db.commit()
    return user, token, recovery_code


def recover(db: Session, email: str, recovery_code: str, new_password: str) -> tuple[User, str, str]:
    email = email.lower()
    _check_limit(db, "recover", email)
    user = db.scalar(select(User).where(User.email == email))
    stored = (user and user.recovery_hash) or ""
    if not hmac.compare_digest(stored, _hash_code(recovery_code)):
        _record_failure(db, "recover", email)
        raise ApiError(401, "recovery_failed", "The email or recovery code is wrong.")
    return _replace_password(db, user, new_password)


def create_reset_link(db: Session, email: str) -> str | None:
    """Return a one-time token, or None if there is no such account. Older links stop working."""
    user = db.scalar(select(User).where(User.email == email.strip().lower(), User.is_demo.is_(False)))
    if user is None:
        return None
    token = secrets.token_urlsafe(32)
    db.execute(delete(ResetLink).where(ResetLink.user_id == user.id))
    db.add(ResetLink(token_hash=_hash(token), user_id=user.id,
                     expires_at=clock.now() + timedelta(minutes=RESET_MINUTES)))
    db.commit()
    return token


def reset_password(db: Session, token: str, new_password: str) -> tuple[User, str, str]:
    # Deleting the link in the same statement that checks it means it can only work once.
    user_id = db.scalar(delete(ResetLink).where(
        ResetLink.token_hash == _hash(token), ResetLink.expires_at > clock.now()).returning(ResetLink.user_id))
    if user_id is None:
        raise ApiError(401, "bad_reset_link", "This link is no longer valid. Please ask for a new one.")
    return _replace_password(db, db.get_one(User, user_id), new_password)


# The user's own data


def set_ai_consent(db: Session, user: User, agree: bool) -> None:
    user.ai_consent_at = (user.ai_consent_at or clock.now()) if agree else None
    db.commit()


def export(db: Session, user: User) -> dict:
    """Every row the user owns, by table. Sessions and reset links are left out because they are secrets."""

    def mine(model):
        return model.user_id == user.id

    meals = select(Meal.id).where(mine(Meal))
    weeks = select(PlanWeek.id).where(mine(PlanWeek))
    days = select(PlanDay.id).where(PlanDay.week_id.in_(weeks))
    owned = {m: mine(m) for m in (
        Profile, Target, WeighIn, Meal, PlanWeek, TelegramLink, Report, JobRun, AiUsage)}
    owned |= {MealItem: MealItem.meal_id.in_(meals), PlanDay: PlanDay.week_id.in_(weeks),
              PlanItem: PlanItem.day_id.in_(days)}

    def rows(model, where) -> list[dict]:
        columns = [c for c in model.__table__.columns if not c.name.endswith("_hash")]
        return [dict(r) for r in db.execute(select(*columns).where(where)).mappings()]

    account = dict(id=user.id, email=user.email, created_at=user.created_at, ai_consent_at=user.ai_consent_at)
    return {"account": account} | {m.__tablename__: rows(m, where) for m, where in owned.items()}


def _confirm_password(db: Session, user: User, password: str) -> None:
    _check_limit(db, "login", user.email)
    if not _password_ok(user.password_hash, password):
        _record_failure(db, "login", user.email)
        raise ApiError(403, "wrong_password", "That password is not right.")


def change_password(db: Session, user: User, password: str, new_password: str) -> tuple[User, str, str]:
    _confirm_password(db, user, password)
    return _replace_password(db, user, new_password)


def delete_account(db: Session, user: User, password: str) -> None:
    _confirm_password(db, user, password)
    _clear_failures(db, user.email)
    db.execute(delete(User).where(User.id == user.id))  # the database removes everything that belongs to them
    db.commit()
