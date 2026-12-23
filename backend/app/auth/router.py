import hmac
from datetime import UTC
from ipaddress import ip_address
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from app.auth import service
from app.config import settings
from app.deps import COOKIE, current_user, get_db, writable_user
from app.errors import ApiError
from app.models import User
from app.rewards.service import is_owner, is_owner_email

router = APIRouter(prefix="/auth")

# The upper limits stop very long input from keeping the server busy.
Password = Annotated[str, Field(max_length=200)]
NewPassword = Annotated[str, Field(min_length=10, max_length=200)]
Code = Annotated[str, Field(max_length=100)]


def _is_from_vercel(request: Request) -> bool:
    """Only our website's Vercel project knows this secret. Without the setting, nobody is believed."""
    secret, given = settings().proxy_secret, request.headers.get("x-evexia-proxy", "")
    return bool(secret) and hmac.compare_digest(given.encode(), secret.encode())


def caller_address(request: Request) -> str:
    """Every public request to Render passes through Cloudflare, which sets CF-Connecting-IP itself and refuses
    a caller's own. For the website that is Vercel's address, shared by visitors. X-Forwarded-For can be faked,
    so it counts only with the secret: Vercel puts the visitor in it, and Cloudflare adds Vercel's address after."""
    if settings().is_live:
        if _is_from_vercel(request):
            visitor = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
            try:
                return str(ip_address(visitor))
            except ValueError:
                pass  # not an address: go on as for everyone else
        if given := request.headers.get("cf-connecting-ip"):
            return given
    return request.client.host if request.client else ""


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


class TermsIn(BaseModel):
    terms: Literal[service.TERMS]


class ChangePasswordIn(BaseModel):
    password: Password
    new_password: NewPassword


class DeleteIn(BaseModel):
    password: Password


def _user_out(user: User) -> dict:
    return dict(id=user.id, email=user.email, is_demo=user.is_demo, has_profile=user.profile is not None,
                ai_consent=user.ai_consent_at is not None, terms_ok=service.terms_ok(user),
                is_owner=is_owner(user),
                steps_deleted_at=user.steps_deleted_at and user.steps_deleted_at.astimezone(UTC))


def _cookie_flags() -> dict:
    return dict(httponly=True, samesite="lax", secure=settings().app_env != "local")


def _set_cookie(response: Response, user: User, token: str) -> None:
    days = service.DEMO_SESSION_DAYS if user.is_demo else service.SESSION_DAYS
    response.set_cookie(COOKIE, token, max_age=days * 24 * 60 * 60, **_cookie_flags())


@router.post("/signup", status_code=201)
def signup(body: SignupIn, response: Response, db: Session = Depends(get_db)) -> dict:
    if is_owner_email(body.email):  # emails are not checked, so anybody could become the owner this way
        raise ApiError(403, "owner_email", "This email cannot be used for a new account.")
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


@router.post("/terms")
def terms(body: TermsIn, user: User = Depends(writable_user), db: Session = Depends(get_db)) -> dict:
    """For people who agreed to an older version."""
    service.accept_terms(db, user)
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
