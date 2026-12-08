"""Password hashing and login tokens. Kept free of web-framework code so it is easy to test."""
import base64
import hashlib
import hmac
import os
from datetime import datetime, timedelta, timezone

import jwt  # PyJWT

_N, _R, _P = 2 ** 14, 8, 1  # scrypt cost settings (about 16 MB of memory per hash)


def hash_password(password: str) -> str:
    """Return 'scrypt$N$r$p$salt$hash'. A fresh random salt means equal passwords give different hashes."""
    salt = os.urandom(16)
    digest = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=_N, r=_R, p=_P, dklen=32)
    b64 = lambda raw: base64.b64encode(raw).decode("ascii")
    return f"scrypt${_N}${_R}${_P}${b64(salt)}${b64(digest)}"


def verify_password(password: str, stored: str) -> bool:
    try:
        scheme, n, r, p, salt_b64, hash_b64 = stored.split("$")
        if scheme != "scrypt":
            return False
        salt, expected = base64.b64decode(salt_b64), base64.b64decode(hash_b64)
        digest = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=int(n), r=int(r), p=int(p), dklen=len(expected))
    except (ValueError, TypeError):
        return False
    return hmac.compare_digest(digest, expected)  # constant-time comparison


# Used when the e-mail is unknown, so "no such user" and "wrong password" take similar time.
DUMMY_HASH = hash_password("not-a-real-password")


def create_access_token(user_id: str, secret_key: str, minutes: int) -> str:
    now = datetime.now(timezone.utc)
    payload = {"sub": user_id, "iat": now, "exp": now + timedelta(minutes=minutes)}
    return jwt.encode(payload, secret_key, algorithm="HS256")


def decode_access_token(token: str, secret_key: str) -> str | None:
    """Return the user id if the token is genuine and unexpired, otherwise None."""
    try:
        payload = jwt.decode(token, secret_key, algorithms=["HS256"], options={"require": ["exp", "sub"]})
    except jwt.PyJWTError:
        return None
    sub = payload.get("sub")
    return sub if isinstance(sub, str) else None
