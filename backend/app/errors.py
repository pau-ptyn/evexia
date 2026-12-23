from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class ApiError(Exception):
    """An error whose message can be shown to the user."""

    def __init__(self, status: int, code: str, message: str):
        super().__init__(code)
        self.status, self.code, self.message = status, code, message


def _body(code: str, message: str, **more) -> dict:
    return {"error": {"code": code, "message": message, **more}}


def install(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def api_error(_: Request, e: ApiError):
        return JSONResponse(_body(e.code, e.message), e.status)

    @app.exception_handler(RequestValidationError)
    async def invalid(_: Request, e: RequestValidationError):
        # Field names only: the rejected values may be private.
        fields = sorted({str(x["loc"][-1]) for x in e.errors()})
        return JSONResponse(_body("invalid", "Please check the highlighted fields.", fields=fields), 422)
