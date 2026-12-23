"""Tells the owner by email that somebody asked for a reward. The only place that talks to Resend."""

import logging
from datetime import date

import httpx

from app import clock
from app.config import settings
from app.models import RewardRequest

log = logging.getLogger(__name__)
URL = "https://api.resend.com/emails"


def _http() -> httpx.Client:
    if settings().app_env == "test":
        raise RuntimeError("tests must replace this")
    return httpx.Client(timeout=15)


def send_request(request: RewardRequest, email: str) -> bool:
    """True when Resend took the email. Never raises, so a failure cannot break the request."""
    s = settings()
    owner = s.owner_email.strip()
    if not s.resend_api_key or not owner:
        return False
    if owner != _line(owner):
        log.warning("reward email: OWNER_EMAIL is not one address")
        return False
    try:
        who = _line(email)
        body = {
            "from": _line(s.mail_from),
            "to": [owner],
            "subject": f"Evexia: \u20b1{request.pesos} reward request from {who}",
            "text": _text(request, who),
        }
        # Resend remembers this key for 24 hours and does not send the same request twice.
        headers = {"Authorization": f"Bearer {s.resend_api_key}", "Idempotency-Key": f"reward-request-{request.id}"}
        with _http() as http:
            status = http.post(URL, json=body, headers=headers).status_code
    except Exception as e:  # noqa: BLE001 - only the kind: the message could hold the key or an address
        log.warning("reward email: %s", type(e).__name__)
        return False
    if status != 200:
        log.warning("reward email: status %s", status)
    return status == 200


def _line(value: str) -> str:
    """One line, so a value cannot add an email header or a line of its own."""
    return " ".join("".join(c if c.isprintable() else " " for c in value).split())


def _text(request: RewardRequest, who: str) -> str:
    asked = request.asked_at.astimezone(clock.MANILA)
    proof = request.proof
    return "\n".join([
        f"{who} asked for \u20b1{request.pesos} for {request.points:,} points.",
        f"Asked on {asked:%B} {asked.day}, {asked.year}, {asked:%I:%M %p} (Manila time).".replace(", 0", ", "),
        "",
        f"Earned in all: {_count(proof['earned'], 'point')}",
        f"Used before this: {_count(proof['spent_before'], 'point')}",
        "",
        "The last 28 days with a point, newest first:",
        *[_day(d) for d in proof["days"]],
        "",
        "To decide, open Evexia, then Settings, Reward requests. The QR code is only there.",
        "Evexia sends no money. You pay by hand.",
    ])


def _day(d: dict) -> str:
    when = date.fromisoformat(d["date"])
    did = [
        _count(d[key], one, many)
        for key, one, many in (
            ("steps", "step", None),
            ("squats", "squat", None),
            ("push_ups", "push-up", None),
            ("plank_seconds", "second of plank", "seconds of plank"),
        )
        if d[key]
    ]
    return f"{when:%a, %b} {when.day}: {_count(d['points'], 'point')} ({', '.join(did)})"


def _count(n: int, one: str, many: str | None = None) -> str:
    return f"{n:,} {one if n == 1 else many or one + 's'}"
