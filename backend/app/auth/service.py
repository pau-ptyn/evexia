"""Accounts. Tokens and codes are long and random, so a plain SHA-256 of them is safe to store."""

import hashlib
import hmac
import secrets
from collections.abc import Iterable
from datetime import timedelta
from ipaddress import ip_address, ip_network

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import clock
from app.errors import ApiError
from app.models import (
    AiUsage,
    ExerciseCheck,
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
    RewardRequest,
    StepDay,
    Target,
    TelegramLink,
    User,
    UserSession,
    WeighIn,
)

SESSION_DAYS = 30
DEMO_SESSION_DAYS = 1
RESET_MINUTES = 30
MAX_FAILURES = 5  # for one email from one address
MAX_ADDRESS_FAILURES = 100  # many people can share one address
MAX_EMAIL_FAILURES = 50  # from all addresses together
MAX_DEMO_LOGINS = 30  # from one address
MAX_DEMO_SESSIONS = 200
FAILURE_WINDOW = timedelta(minutes=15)
TERMS = "2026-12-24.1"  # change it, also in frontend/src/lib/terms.ts, when the terms change
DEMO_EMAIL = "demo@evexia.invalid"  # .invalid can never be a real address
CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no I, O, 0 or 1

# OWASP's 19 MiB setting: the library default of 64 MiB per login is heavy for a small free server.
_hasher = PasswordHasher(time_cost=2, memory_cost=19456, parallelism=1)
_unknown_user_hash = _hasher.hash(secrets.token_urlsafe())
_address_secret = secrets.token_bytes(32)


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


# Failed attempts. Each one is counted for the address with the email, for the address, and for the email.


def _attempt_key(kind: str, who: object) -> str:
    return _hash(f"{kind}:{who}")


def _address_key(kind: str, address: str, email: str = "") -> str:
    """Keyed, because a plain hash of an address is easy to guess. A restart forgets these counts;
    the count for the email stays."""
    try:
        ip = ip_address(address)
        if ip.version == 6:  # one home or phone has a whole /64
            address = str(ip_network((ip, 64), strict=False))
    except ValueError:
        pass  # not an IP address, as in tests
    return hmac.new(_address_secret, f"{kind}:{email}:{address}".encode(), "sha256").hexdigest()


def _lock(db: Session, email: str) -> None:
    """Hold a lock on the email until the transaction ends, so parallel guesses are counted
    and a login cannot slip past a password reset."""
    db.execute(select(func.pg_advisory_xact_lock(func.hashtextextended(_hash(email), 0))))


def _check_limits(db: Session, limits: dict[str, int]) -> None:
    """Raise 429 when any key has reached its limit."""
    counts = dict(db.execute(select(LoginAttempt.key_hash, func.count()).where(
        LoginAttempt.key_hash.in_(limits), LoginAttempt.at > clock.now() - FAILURE_WINDOW
    ).group_by(LoginAttempt.key_hash)).all())
    if any(counts.get(key, 0) >= limit for key, limit in limits.items()):
        raise ApiError(429, "too_many_attempts", "Too many tries. Please wait 15 minutes and try again.")


def _guess_limits(kind: str, email: str, address: str) -> dict[str, int]:
    return {_address_key(kind, address, email): MAX_FAILURES, _address_key("address", address): MAX_ADDRESS_FAILURES,
            _attempt_key(kind, email): MAX_EMAIL_FAILURES}


def _record(db: Session, keys: Iterable[str]) -> None:
    now = clock.now()
    db.execute(delete(LoginAttempt).where(LoginAttempt.at <= now - FAILURE_WINDOW))
    db.add_all(LoginAttempt(key_hash=key, at=now) for key in keys)
    db.commit()


def _forget(db: Session, *keys: str) -> None:
    db.execute(delete(LoginAttempt).where(LoginAttempt.key_hash.in_(keys)))


def _forget_user(db: Session, user: User) -> None:
    _forget(db, _attempt_key("login", user.email), _attempt_key("recover", user.email), _attempt_key("confirm", user.id))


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
    user = User(email=email, password_hash=_hasher.hash(password), recovery_hash=_hash_code(recovery_code),
                terms_version=TERMS, terms_accepted_at=clock.now())
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()  # also gives the invite back
        raise ApiError(409, "email_taken", "This email already has an account. Please log in.") from None
    token = _start_session(db, user)
    db.commit()
    return user, token, recovery_code


def login(db: Session, email: str, password: str, address: str) -> tuple[User, str]:
    email = email.lower()
    limits = _guess_limits("login", email, address)
    _lock(db, email)
    _check_limits(db, limits)
    user = db.scalar(select(User).where(User.email == email))
    # Checking a password for unknown emails too keeps the response time the same.
    if not _password_ok(user.password_hash if user else _unknown_user_hash, password):
        _record(db, limits)
        raise ApiError(401, "login_failed", "The email or password is wrong.")
    _forget(db, _address_key("login", address, email))
    token = _start_session(db, user)
    db.commit()
    return user, token


def demo_login(db: Session, address: str) -> tuple[User, str]:
    limits = {_address_key("demo", address): MAX_DEMO_LOGINS}
    _check_limits(db, limits)
    user = db.scalar(select(User).where(User.email == DEMO_EMAIL))
    if user is None:
        raise ApiError(503, "demo_unavailable", "The sample account is not ready yet.")
    token = _start_session(db, user)
    db.flush()
    newest = select(UserSession.token_hash).where(UserSession.user_id == user.id).order_by(
        UserSession.expires_at.desc()).limit(MAX_DEMO_SESSIONS)
    db.execute(delete(UserSession).where(UserSession.user_id == user.id, UserSession.token_hash.not_in(newest)))
    _record(db, limits)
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
    _forget_user(db, user)
    token = _start_session(db, user)
    db.commit()
    return user, token, recovery_code


def recover(db: Session, email: str, recovery_code: str, new_password: str, address: str) -> tuple[User, str, str]:
    email = email.lower()
    limits = _guess_limits("recover", email, address)
    _lock(db, email)
    _check_limits(db, limits)
    user = db.scalar(select(User).where(User.email == email))
    stored = (user and user.recovery_hash) or ""
    if not hmac.compare_digest(stored, _hash_code(recovery_code)):
        _record(db, limits)
        raise ApiError(401, "recovery_failed", "The email or recovery code is wrong.")
    _forget(db, _address_key("login", address, email), _address_key("recover", address, email))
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


def terms_ok(user: User) -> bool:
    """Whether they agreed to the terms we have now. Nobody agrees for the sample account."""
    return user.is_demo or user.terms_version == TERMS


def accept_terms(db: Session, user: User) -> None:
    if not terms_ok(user):
        user.terms_version, user.terms_accepted_at = TERMS, clock.now()
        db.commit()


def export(db: Session, user: User) -> dict:
    """Every row the user owns, by table. Sessions and reset links are left out because they are secrets."""

    def mine(model):
        return model.user_id == user.id

    meals = select(Meal.id).where(mine(Meal))
    weeks = select(PlanWeek.id).where(mine(PlanWeek))
    days = select(PlanDay.id).where(PlanDay.week_id.in_(weeks))
    owned = {m: mine(m) for m in (
        Profile, Target, WeighIn, Meal, PlanWeek, TelegramLink, Report, JobRun, AiUsage, StepDay,
        ExerciseCheck, RewardRequest)}
    owned |= {MealItem: MealItem.meal_id.in_(meals), PlanDay: PlanDay.week_id.in_(weeks),
              PlanItem: PlanItem.day_id.in_(days)}

    def rows(model, where) -> list[dict]:
        columns = [c for c in model.__table__.columns if not c.name.endswith("_hash")]
        if model is RewardRequest:  # a picture does not fit in JSON
            columns = [c for c in columns if c.name != "qr"] + [RewardRequest.qr.is_not(None).label("has_qr")]
        return [dict(r) for r in db.execute(select(*columns).where(where)).mappings()]

    account = dict(id=user.id, email=user.email, created_at=user.created_at, ai_consent_at=user.ai_consent_at,
                   terms_version=user.terms_version, terms_accepted_at=user.terms_accepted_at,
                   steps_deleted_at=user.steps_deleted_at)
    return {"account": account} | {m.__tablename__: rows(m, where) for m, where in owned.items()}


def _confirm_password(db: Session, user: User, password: str) -> None:
    """Counted apart from logins, so nobody outside can stop a signed in person."""
    limits = {_attempt_key("confirm", user.id): MAX_FAILURES}
    _lock(db, user.email)
    _check_limits(db, limits)
    if not _password_ok(user.password_hash, password):
        _record(db, limits)
        raise ApiError(403, "wrong_password", "That password is not right.")


def change_password(db: Session, user: User, password: str, new_password: str) -> tuple[User, str, str]:
    _confirm_password(db, user, password)
    return _replace_password(db, user, new_password)


def delete_account(db: Session, user: User, password: str) -> None:
    _confirm_password(db, user, password)
    _forget_user(db, user)
    db.execute(delete(User).where(User.id == user.id))  # the database removes everything that belongs to them
    db.commit()
