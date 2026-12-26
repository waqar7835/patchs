import logging
import re
from datetime import datetime, timedelta, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import ratelimit
from app.core.config import Settings, get_settings
from app.core.security import (
    COOKIE_NAME,
    hash_code,
    make_session_token,
    new_code,
)
from app.db import get_db
from app.deps import current_user
from app.models import LoginCode, User
from app.services import emails, google, mailer
from app.services.site import get_site

log = logging.getLogger("patchneedle.auth")

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])

EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$")


class EmailIn(BaseModel):
    email: str = Field(max_length=254)


class VerifyIn(EmailIn):
    code: str = Field(min_length=6, max_length=6)


class GoogleIn(BaseModel):
    credential: str = Field(min_length=10, max_length=4000)


class UserOut(BaseModel):
    email: str
    name: str
    is_admin: bool


def _now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _clean_email(raw: str) -> str:
    email = raw.strip().lower()
    if not EMAIL_RE.match(email):
        raise HTTPException(status_code=422, detail="Enter a valid email address.")
    return email


def _login(db: Session, response: Response, settings: Settings, email: str, name: str = "") -> User:
    user = db.scalar(select(User).where(User.email == email))
    if not user:
        user = User(email=email, name=name)
        db.add(user)
    if name and not user.name:
        user.name = name
    # Admin rights follow the ADMIN_EMAILS setting (re-checked on every sign-in).
    user.is_admin = email in settings.admin_email_set
    db.commit()
    response.set_cookie(
        COOKIE_NAME,
        make_session_token(user.id),
        max_age=settings.session_days * 86400,
        httponly=True,
        secure=settings.is_production,
        samesite="lax",
        path="/",
    )
    return user


@router.post("/request-code")
def request_code(
    body: EmailIn, request: Request, db: Annotated[Session, Depends(get_db)]
) -> dict[str, str]:
    email = _clean_email(body.email)
    ratelimit.check(f"code-ip:{ratelimit.client_ip(request)}", 20, 3600)
    ratelimit.check(f"code-email:{email}", 5, 3600)
    code = new_code()
    db.add(
        LoginCode(email=email, code_hash=hash_code(email, code), expires_at=_now() + timedelta(minutes=10))
    )
    db.commit()
    mail = emails.login_code(get_site(db), email, code)
    try:
        mailer.send_mail(mail.to, mail.subject, mail.text, html=mail.html)
    except Exception as exc:
        log.exception("Sign-in code could not be emailed")
        raise HTTPException(status_code=502, detail="We could not send the email. Please try again in a few minutes.") from exc
    # Same answer whether or not the account exists.
    return {"status": "sent"}


@router.post("/verify-code", response_model=UserOut)
def verify_code(
    body: VerifyIn,
    request: Request,
    response: Response,
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> User:
    email = _clean_email(body.email)
    ratelimit.check(f"verify-ip:{ratelimit.client_ip(request)}", 30, 3600)
    row = db.scalar(
        select(LoginCode)
        .where(LoginCode.email == email, LoginCode.used.is_(False))
        .order_by(LoginCode.id.desc())
    )
    bad = HTTPException(status_code=400, detail="That code is not valid. Ask for a new one.")
    if not row or row.expires_at < _now() or row.attempts >= 5:
        raise bad
    row.attempts += 1
    if row.code_hash != hash_code(email, body.code.strip()):
        db.commit()
        raise bad
    row.used = True
    db.commit()
    return _login(db, response, settings, email)


@router.post("/google", response_model=UserOut)
def google_login(
    body: GoogleIn,
    request: Request,
    response: Response,
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> User:
    ratelimit.check(f"google-ip:{ratelimit.client_ip(request)}", 30, 3600)
    info = google.verify_google_credential(body.credential)
    if not info:
        raise HTTPException(status_code=400, detail="Google sign-in failed.")
    return _login(db, response, settings, info["email"], info["name"])


@router.post("/logout")
def logout(response: Response) -> dict[str, str]:
    response.delete_cookie(COOKIE_NAME, path="/")
    return {"status": "signed_out"}


@router.get("/me", response_model=UserOut)
def me(user: Annotated[User, Depends(current_user)]) -> User:
    return user
