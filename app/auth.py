import hashlib
import os
import secrets
from datetime import timedelta
from typing import Annotated

import bcrypt
import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .db import RefreshToken, User, get_db, now

# random fallback: tokens die on restart, set JWT_SECRET to keep them
SECRET = os.environ.get("JWT_SECRET") or secrets.token_urlsafe(32)
TTL = timedelta(minutes=int(os.environ.get("JWT_TTL_MINUTES", "15")))
REFRESH_TTL = timedelta(days=int(os.environ.get("JWT_REFRESH_TTL_DAYS", "7")))
bearer = HTTPBearer(auto_error=False)


def unauthorized(detail: str):
    return HTTPException(401, detail, headers={"WWW-Authenticate": "Bearer"})


def verify_password(pw: str, hashed: str) -> bool:
    return bcrypt.checkpw(pw.encode(), hashed.encode())


def create_token(user: User) -> str:
    t = now()
    claims = {"sub": str(user.id), "role": user.role, "iat": t, "exp": t + TTL}
    return jwt.encode(claims, SECRET, algorithm="HS256")


def _sha(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def issue_tokens(db: Session, user: User) -> dict:
    """New access + refresh pair. Caller commits."""
    # expired rows are dropped here so the table does not grow forever
    db.execute(delete(RefreshToken).where(RefreshToken.expires_at < now()))
    refresh = secrets.token_urlsafe(32)
    db.add(RefreshToken(token_hash=_sha(refresh), user_id=user.id, expires_at=now() + REFRESH_TTL))
    return {"access_token": create_token(user), "refresh_token": refresh, "token_type": "bearer"}


def take_refresh(db: Session, token: str) -> User:
    """Consume a refresh token (one use only) and return its user."""
    row = db.scalar(
        select(RefreshToken).where(
            RefreshToken.token_hash == _sha(token), RefreshToken.expires_at > now()
        )
    )
    if row is None:
        raise unauthorized("Invalid or expired refresh token")
    db.delete(row)
    user = db.get(User, row.user_id)
    if user.is_blocked:
        db.commit()  # keep the consumed token gone
        raise HTTPException(403, "User is blocked")
    return user


def current_user(
    cred: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
    db: Annotated[Session, Depends(get_db)],
) -> User:
    if cred is None:
        raise unauthorized("Not authenticated")
    try:
        sub = jwt.decode(cred.credentials, SECRET, algorithms=["HS256"])["sub"]
    except (jwt.PyJWTError, KeyError):
        raise unauthorized("Invalid or expired token")
    # role and block state come from the DB, so changes apply without re-login
    user = db.get(User, int(sub))
    if user is None:
        raise unauthorized("User no longer exists")
    if user.is_blocked:
        raise HTTPException(403, "User is blocked")
    return user


Me = Annotated[User, Depends(current_user)]


def require_admin(me: Me) -> User:
    if me.role != "admin":
        raise HTTPException(403, "Admin only")
    return me


Admin = Annotated[User, Depends(require_admin)]


def require_self_or_admin(me: User, owner_id: int):
    if me.role != "admin" and me.id != owner_id:
        raise HTTPException(403, "Not allowed")
