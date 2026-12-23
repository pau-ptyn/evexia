from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from app.auth import service
from app.config import settings
from app.deps import COOKIE, current_user, get_db, writable_user
from app.models import User

router = APIRouter(prefix="/auth")

# The upper limits stop very long input from keeping the server busy.
Password = Annotated[str, Field(max_length=200)]
NewPassword = Annotated[str, Field(min_length=10, max_length=200)]
Code = Annotated[str, Field(max_length=100)]


def caller_address(request: Request) -> str:
    """Every public request to Render passes through Cloudflare, which sets this header itself and refuses
    a caller's own. X-Forwarded-For can be faked. For the website it is Vercel's address, shared by visitors."""
    given = request.headers.get("cf-connecting-ip") if settings().is_live else None
    return given or (request.client.host if request.client else "")


Address = Annotated[str, Depends(caller_address)]


class SignupIn(BaseModel):
    email: EmailStr
    password: NewPassword
    invite_code: Code
    is_adult: Literal[True]
    terms: Literal[service.TERMS]  # the version the person read; an old page must be loaded again


class LoginIn(BaseModel):
    email: EmailStr
    password: Password


class RecoverIn(BaseModel):
    email: EmailStr
    recovery_code: Code
    new_password: NewPassword


class ResetIn(BaseModel):
    token: Code
    new_password: NewPassword


class ConsentIn(BaseModel):
    agree: bool


class ChangePasswordIn(BaseModel):
    password: Password
    new_password: NewPassword


class DeleteIn(BaseModel):
    password: Password


def _user_out(user: User) -> dict:
    return dict(id=user.id, email=user.email, is_demo=user.is_demo, has_profile=user.profile is not None,
                ai_consent=user.ai_consent_at is not None)


def _cookie_flags() -> dict:
    return dict(httponly=True, samesite="lax", secure=settings().app_env != "local")


def _set_cookie(response: Response, user: User, token: str) -> None:
    days = service.DEMO_SESSION_DAYS if user.is_demo else service.SESSION_DAYS
    response.set_cookie(COOKIE, token, max_age=days * 24 * 60 * 60, **_cookie_flags())


@router.post("/signup", status_code=201)
def signup(body: SignupIn, response: Response, db: Session = Depends(get_db)) -> dict:
    user, token, recovery_code = service.signup(db, body.email, body.password, body.invite_code)
    _set_cookie(response, user, token)
    return {"user": _user_out(user), "recovery_code": recovery_code}


@router.post("/login")
def login(body: LoginIn, response: Response, address: Address, db: Session = Depends(get_db)) -> dict:
    user, token = service.login(db, body.email, body.password, address)
    _set_cookie(response, user, token)
    return {"user": _user_out(user)}


@router.post("/demo")
def demo(response: Response, address: Address, db: Session = Depends(get_db)) -> dict:
    user, token = service.demo_login(db, address)
    _set_cookie(response, user, token)
    return {"user": _user_out(user)}


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, db: Session = Depends(get_db)) -> None:
    if token := request.cookies.get(COOKIE):
        service.logout(db, token)
    response.delete_cookie(COOKIE, **_cookie_flags())


@router.post("/recover")
def recover(body: RecoverIn, response: Response, address: Address, db: Session = Depends(get_db)) -> dict:
    user, token, code = service.recover(db, body.email, body.recovery_code, body.new_password, address)
    _set_cookie(response, user, token)
    return {"user": _user_out(user), "recovery_code": code}


@router.post("/reset")
def reset(body: ResetIn, response: Response, db: Session = Depends(get_db)) -> dict:
    """For the link the owner makes with `python -m app.auth.cli reset-link`."""
    user, token, code = service.reset_password(db, body.token, body.new_password)
    _set_cookie(response, user, token)
    return {"user": _user_out(user), "recovery_code": code}


@router.get("/me")
def me(user: User = Depends(current_user)) -> dict:
    return {"user": _user_out(user)}


@router.post("/password")
def change_password(body: ChangePasswordIn, response: Response, user: User = Depends(writable_user),
                    db: Session = Depends(get_db)) -> dict:
    user, token, code = service.change_password(db, user, body.password, body.new_password)
    _set_cookie(response, user, token)
    return {"user": _user_out(user), "recovery_code": code}


@router.post("/ai-consent")
def ai_consent(body: ConsentIn, user: User = Depends(writable_user), db: Session = Depends(get_db)) -> dict:
    service.set_ai_consent(db, user, body.agree)
    return {"user": _user_out(user)}


@router.get("/export")
def export(response: Response, user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    response.headers["Content-Disposition"] = 'attachment; filename="evexia-data.json"'
    response.headers["Cache-Control"] = "no-store"
    return service.export(db, user)


@router.delete("/me", status_code=204)
def delete_me(body: DeleteIn, response: Response, user: User = Depends(writable_user),
              db: Session = Depends(get_db)) -> None:
    service.delete_account(db, user, body.password)
    response.delete_cookie(COOKIE, **_cookie_flags())
