from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

MANILA = ZoneInfo("Asia/Manila")


def now() -> datetime:
    return datetime.now(UTC)


def today() -> date:
    """The date in Manila, whatever the server's own time zone is."""
    return now().astimezone(MANILA).date()


def monday(d: date) -> date:
    return d - timedelta(days=d.weekday())
