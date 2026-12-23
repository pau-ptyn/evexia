from collections.abc import Iterator

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app import db
from app.errors import ApiError
from app.models import User

COOKIE = "evexia_session"


def get_db() -> Iterator[Session]:
    """One session per request. Services call commit() themselves."""
    s = db.session()
    try:
        yield s
    finally:
        s.close()


def current_user(request: Request, s: Session = Depends(get_db)) -> User:
    from app.auth.service import user_for_token

    token = request.cookies.get(COOKIE)
    user = user_for_token(s, token) if token else None
    if user is None:
        raise ApiError(401, "not_signed_in", "Please log in.")
    return user


def writable_user(user: User = Depends(current_user)) -> User:
    if user.is_demo:
        raise ApiError(403, "demo_read_only", "This is a sample account, so changes are not saved.")
    return user
