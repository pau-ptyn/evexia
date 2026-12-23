"""Food reads per day, for each user and for the whole app."""
from datetime import date
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import settings
from app.errors import ApiError

# One statement changes both rows, always the user's row first, so two requests at once
# wait for each other and cannot pass a limit or block each other forever.
# A row at its limit is not changed and not returned.
CHANGE = text("""
    INSERT INTO ai_usage AS a (user_id, date, count)
    VALUES (CAST(:user AS uuid), CAST(:day AS date), GREATEST(:step, 0)), (NULL, :day, GREATEST(:step, 0))
    ON CONFLICT (user_id, date) DO UPDATE SET count = GREATEST(a.count + :step, 0)
    WHERE :step < 0 OR a.count < CASE WHEN a.user_id IS NULL THEN :app_limit ELSE :user_limit END
    RETURNING user_id, count
""")


def values(user_id: UUID, day: date, step: int) -> dict:
    s = settings()
    return dict(user=user_id, day=day, step=step, user_limit=s.scans_per_user, app_limit=s.scans_per_app)


def take(db: Session, user_id: UUID, day: date) -> int:
    """Count one read before it happens. Returns how many this user has left."""
    s = settings()
    counts = dict(db.execute(CHANGE, values(user_id, day, 1)).all())
    user_left = s.scans_per_user - counts.get(user_id, s.scans_per_user + 1)
    app_left = s.scans_per_app - counts.get(None, s.scans_per_app + 1)
    if min(user_left, app_left) < 0:
        db.rollback()
        why = (f"You have used your {s.scans_per_user} food reads for today." if user_left < 0
               else "Evexia has used all its food reads for today.")
        raise ApiError(429, "scan_limit", f"{why} You can still search for your food.")
    db.commit()
    return min(user_left, app_left)


def give_back(db: Session, user_id: UUID, day: date) -> None:
    db.execute(CHANGE, values(user_id, day, -1))
    db.commit()
