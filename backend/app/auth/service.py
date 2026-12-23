from sqlalchemy.orm import Session

from app.models import User


def user_for_token(db: Session, token: str) -> User | None:
    raise NotImplementedError  # Task 1
