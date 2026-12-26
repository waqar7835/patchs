from typing import Annotated

from fastapi import Cookie, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import COOKIE_NAME, read_session_token
from app.db import get_db
from app.models import User


def optional_user(
    db: Annotated[Session, Depends(get_db)],
    token: Annotated[str | None, Cookie(alias=COOKIE_NAME)] = None,
) -> User | None:
    user_id = read_session_token(token) if token else None
    return db.get(User, user_id) if user_id else None


def current_user(user: Annotated[User | None, Depends(optional_user)]) -> User:
    if not user:
        raise HTTPException(status_code=401, detail="Please sign in.")
    return user


def admin_user(user: Annotated[User, Depends(current_user)]) -> User:
    # ADMIN_EMAILS is checked on every request, so removing someone takes effect at once.
    if not user.is_admin or user.email not in get_settings().admin_email_set:
        raise HTTPException(status_code=403, detail="Admins only.")
    return user
