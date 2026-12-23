from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from app.config import settings

SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}
EXEMPT = {"/api/telegram/webhook"}  # called by Telegram, which proves itself with its own secret


class OriginCheck:
    """Refuse changes that do not come from our own web page or Android app, before the body is read."""

    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        change = scope["type"] == "http" and scope["method"] not in SAFE_METHODS
        if change and scope["path"] not in EXEMPT and not self._is_ours(scope):
            error = {"code": "bad_origin", "message": "Please use the Evexia page to do this."}
            await JSONResponse({"error": error}, 403)(scope, receive, send)
            return
        await self.app(scope, receive, send)

    @staticmethod
    def _is_ours(scope: Scope) -> bool:
        origins = [value for name, value in scope["headers"] if name == b"origin"]
        if not origins:
            # Browsers always add Origin to a change, and never let another page add this header.
            return dict(scope["headers"]).get(b"x-evexia-app") == b"android"
        return origins == [settings().web_origin.rstrip("/").encode()]
