"""For the week that ends on Sunday: review the target, plan the next week, save and send the report."""

from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from app import clock
from app.jobs import messages, report, runner
from app.models import Report


def run(db, send):
    from app.health import service as health

    today = clock.today()
    # A job that starts after midnight still belongs to the Sunday before.
    sunday = today if today.weekday() == 6 else clock.monday(today) - timedelta(days=1)

    def message(db, user, access):
        if user.created_at.astimezone(clock.MANILA).date() > sunday:
            return None
        saved = select(Report.body).where(Report.user_id == user.id, Report.monday == clock.monday(sunday))
        body = db.scalar(saved)
        if body is None:  # the report is saved last, so a report means the work is done
            _update(db, user, access, sunday, today)
            body = db.scalar(saved)
        return messages.weekly(report.visible(body, health.access(user.profile)))

    return runner.run("weekly", sunday, runner.all_users(db), message, db, send)


def _update(db, user, access, sunday, today):
    from app.exercise import service as exercise
    from app.health import service as health

    review = health.weekly_review(db, user, sunday) if access.calories else None
    access = health.access(user.profile)  # the review reads the newest health answers
    if access.plan:
        next_monday = sunday + timedelta(days=1)
        exercise.ensure_week(db, user, next_monday, start=today if today > next_monday else None)
    monday = clock.monday(sunday)
    db.execute(insert(Report).values(user_id=user.id, monday=monday,
                                     body=report.build(db, user, access, monday, review))
               .on_conflict_do_nothing())
    db.commit()


if __name__ == "__main__":
    runner.main("weekly", run)
