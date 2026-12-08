"""Login tokens (JWT, HS256) via the PyJWT library. The token carries only the user id and expiry.
The user's role is read from the database on every request, so a role change takes effect immediately."""
from datetime import datetime, timedelta, timezone

import jwt


def create_access_token(user_id: str, *, secret_key: str, minutes: int, now: datetime | None = None) -> str:
    now = now or datetime.now(timezone.utc)
    payload = {"sub": user_id, "iat": now, "exp": now + timedelta(minutes=minutes)}
    return jwt.encode(payload, secret_key, algorithm="HS256")


def decode_access_token(token: str, *, secret_key: str) -> str | None:
    """Return the user id, or None if the token is malformed, tampered with, or expired."""
    try:
        payload = jwt.decode(token, secret_key, algorithms=["HS256"], options={"require": ["exp", "sub"]})
    except jwt.PyJWTError:
        return None
    subject = payload.get("sub")
    return subject if isinstance(subject, str) else None
