"""The only place that talks to Telegram. The bot token is part of the URL, so no URL may get out."""

import logging

import httpx

from app import clock
from app.config import settings


class TelegramError(Exception):
    pass


class NotSent(TelegramError):
    """Telegram surely did not send it. Trying again is safe."""


class Blocked(NotSent):
    """The person blocked the bot or closed their Telegram account."""


class Unknown(TelegramError):
    """It may have been sent. Do not try again."""


# httpx writes the full address of every request to its log.
logging.getLogger("httpx").addFilter(lambda record: "api.telegram.org" not in record.getMessage())


def _http() -> httpx.Client:
    return httpx.Client(timeout=15)


def call(method: str, **body) -> None:
    error = None
    try:
        with _http() as http:
            url = f"https://api.telegram.org/bot{settings().telegram_bot_token}/{method}"
            status = http.post(url, json=body).status_code
    except (httpx.ConnectError, httpx.ConnectTimeout):
        error = NotSent("could not connect")
    except Exception:  # noqa: BLE001 - any other error could name the URL
        error = Unknown("no clear answer")
    # Raised out here so the httpx error, which holds the URL, is not attached to ours.
    if error:
        raise error
    if status == 403:
        raise Blocked("status 403")
    if 400 <= status < 500:
        raise NotSent(f"status {status}")
    if status != 200:
        raise Unknown(f"status {status}")


def send(chat_id: str, text: str) -> None:
    # The weekly report goes out just after midnight, so it must not wake anyone.
    asleep = not 6 <= clock.now().astimezone(clock.MANILA).hour < 22
    call("sendMessage", chat_id=chat_id, text=text, disable_notification=asleep)
