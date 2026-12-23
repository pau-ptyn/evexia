"""A food reminder, only for people who logged nothing today."""

from collections import Counter

from app import clock
from app.jobs import messages, runner


def run(db, send):
    from app.meals import service as meals

    if clock.now().astimezone(clock.MANILA).hour < 12:
        return Counter({"too late, day is over": 1})  # GitHub started last night's job after midnight
    today = clock.today()

    def message(db, user, access):
        if not access.food_log or meals.logged_days(db, user, today, today):
            return None
        return messages.NIGHT

    return runner.run("night", today, runner.linked_users(db), message, db, send)


if __name__ == "__main__":
    runner.main("night", run)
