"""Every message the jobs send. Kind and short: no guilt, and no praise for eating less."""

NIGHT = "Hello. If you would like to, you can add today's food in Evexia. A rough estimate is fine."


def morning(day) -> str:
    time = f", about {day.minutes} minutes (estimate)" if day.minutes else ""
    return f"Hello. Today's exercise is {day.title}{time}. Go at your own pace."


def weekly(body: dict) -> str | None:
    # First, because these can ask the person to see a doctor.
    lines = [body[k] for k in ("doctor_note", "reason") if body.get(k)]
    if "average_kg" in body:
        line = f"Average weight: {body['average_kg']:.1f} kg."
        if "change_kg" in body:
            line += f" The week before: {body['average_kg'] - body['change_kg']:.1f} kg."
        lines.append(line)
    days = "1 logged day" if body.get("days_logged") == 1 else f"{body.get('days_logged')} logged days"
    if body.get("days_logged") and "average_kcal_low" not in body:  # this person is not shown calories
        lines.append(f"Food: {days}.")
    elif body.get("days_logged"):
        protein = f" and {body['average_protein']} g protein" if "average_protein" in body else ""
        lines.append(f"Food: about {body['average_kcal_low']:,} to {body['average_kcal_high']:,} kcal{protein} "
                     f"a day (estimate), from {days}.")
    if body.get("workouts_done"):
        lines.append(f"Exercise: {body['workouts_done']} of {body['workouts_planned']} workouts done.")
    elif "workouts_done" in body:
        lines.append("A new week is ready when you are.")
    if not lines:
        return None
    return "\n".join(["Your week in Evexia", "", *lines, "", "You can see more in the app."])
