"""Shared request dependencies: database session and the current authenticated user."""
from fastapi import Depends, Request
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from .errors import AppError
from .models import User
from .tokens import decode_access_token

# auto_error=False so that OUR error format is used instead of FastAPI's default 401 body.
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login", auto_error=False)
_BEARER = {"WWW-Authenticate": "Bearer"}


def get_db(request: Request):
    db = request.app.state.session_factory()
    try:
        yield db
    finally:
        db.close()


def get_current_user(request: Request, token: str | None = Depends(oauth2_scheme),
                     db: Session = Depends(get_db)) -> User:
    if not token:
        raise AppError(401, "not_authenticated", "Authentication is required.", headers=_BEARER)
    user_id = decode_access_token(token, secret_key=request.app.state.settings.secret_key)
    user = db.get(User, user_id) if user_id else None
    if user is None or not user.is_active:
        raise AppError(401, "invalid_token", "The access token is invalid or has expired.", headers=_BEARER)
    return user


def require_role(*allowed_roles: str):
    """Dependency factory that checks if current user has one of the allowed roles."""
    def role_checker(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> User:
        role_name = user.role.name if user.role else None
        if not role_name or role_name not in allowed_roles:
            raise AppError(403, "forbidden", f"Access restricted. Required role: {', '.join(allowed_roles)}")
        return user
    return role_checker

