"""For the week that ends on Sunday: review the target, plan the next week, save and send the report."""

from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from app import clock
from app.jobs import messages, report, runner
from app.models import Report


def run(db, send):
    from app.exercise import service as exercise
    from app.health import service as health

    today = clock.today()
    sunday = clock.monday(today) - timedelta(days=1)  # the last one that is over, also when today is a Sunday

    def message(db, user, access):
        if user.created_at.astimezone(clock.MANILA).date() > sunday:
            return None
        saved = select(Report.body).where(Report.user_id == user.id, Report.monday == clock.monday(sunday))
        body = db.scalar(saved)
        if body is None:
            _review(db, user, access, sunday)
            body = db.scalar(saved)
        access = health.access(user.profile)  # the review reads the newest health answers
        if access.plan:  # also when the report was saved before, because planning may have failed then
            next_monday = sunday + timedelta(days=1)
            exercise.ensure_week(db, user, next_monday, start=today if today > next_monday else None)
        return messages.weekly(report.visible(body, access))

    return runner.run("weekly", sunday, runner.all_users(db), message, db, send)


def _review(db, user, access, sunday):
    """One commit for the new target and the report about it, so a rerun never reviews the same week twice."""
    from app.health import service as health

    review = health.weekly_review(db, user, sunday) if access.calories else None
    access = health.access(user.profile)
    monday = clock.monday(sunday)
    body = report.build(db, user, access, monday, review)
    if access.weight and not access.calories:  # a very low weight
        body["doctor_note"] = health.message(user.profile)
    db.execute(insert(Report).values(user_id=user.id, monday=monday, body=body).on_conflict_do_nothing())
    db.commit()


if __name__ == "__main__":
    runner.main("weekly", run)
