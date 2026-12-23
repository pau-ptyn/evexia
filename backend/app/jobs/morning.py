"""Today's exercise."""

from app import clock
from app.jobs import messages, runner


def run(db, send):
    from app.exercise import service as exercise

    today = clock.today()

    def message(db, user, access):
        day = exercise.day(db, user, today) if access.plan else None
        if day is None or day.kind != "workout" or day.done_at:
            return None
        return messages.morning(day)

    return runner.run("morning", today, runner.linked_users(db), message, db, send)


if __name__ == "__main__":
    runner.main("morning", run)
