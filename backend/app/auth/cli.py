"""Owner commands: python -m app.auth.cli invite | reset-link EMAIL | demo"""

import argparse
import sys

from app import db
from app.auth import service
from app.config import settings


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="python -m app.auth.cli")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("invite", help="make a sign up code that works once")
    commands.add_parser("reset-link", help="make a short-lived link to set a new password").add_argument("email")
    commands.add_parser("demo", help="create the read-only sample user if it is missing")
    args = parser.parse_args(argv)

    with db.session() as s:
        if args.command == "invite":
            print(service.create_invite(s))
        elif args.command == "demo":
            print("Demo user created." if service.create_demo_user(s) else "Demo user is already there.")
        else:
            token = service.create_reset_link(s, args.email)
            if token is None:
                sys.exit("No account has that email.")
            # After "#", so the token is never sent in a page request or written to a server log.
            print(f"{settings().web_origin.rstrip('/')}/reset#token={token}")


if __name__ == "__main__":
    main()
