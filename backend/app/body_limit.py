from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

MAX_BODY = 64 * 1024
# These check their own, larger limit after checking the user.
OWN_LIMIT = {"/api/meals/read-photo", "/api/rewards/requests"}


class BodyLimit:
    """Refuse large requests, so nobody can fill the free server's small memory."""

    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or scope["path"] in OWN_LIMIT:
            await self.app(scope, receive, send)
            return
        read: list[Message] = []
        size, more = 0, True
        while more:
            message = await receive()
            read.append(message)
            size += len(message.get("body", b""))
            more = message.get("more_body", False)
            if size > MAX_BODY:
                error = {"code": "too_big", "message": "This is too large to send."}
                await JSONResponse({"error": error}, 413, {"Connection": "close"})(scope, receive, send)
                return

        async def replay() -> Message:
            return read.pop(0) if read else await receive()

        await self.app(scope, replay, send)
