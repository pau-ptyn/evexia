"""Tell Telegram where to send messages: python -m app.telegram.setup https://api.example.com"""

import sys

from app.config import settings
from app.telegram import client


def main(args: list[str]) -> None:
    if len(args) != 1 or not args[0].startswith("https://"):
        sys.exit("Usage: python -m app.telegram.setup https://your-api-address")
    secret = settings().telegram_webhook_secret
    if not settings().telegram_bot_token or not secret:
        sys.exit("Set TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET first.")
    try:
        client.call("setWebhook", url=args[0].rstrip("/") + "/api/telegram/webhook", secret_token=secret,
                    allowed_updates=["message"])
    except client.TelegramError as e:
        sys.exit(f"Telegram did not accept it: {e}")
    print("Telegram webhook is set.")


if __name__ == "__main__":
    main(sys.argv[1:])
