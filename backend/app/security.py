"""Local prototype account security: PBKDF2 passwords and signed bearer tokens."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import time
from pathlib import Path

TOKEN_TTL_SECONDS = 12 * 60 * 60
PBKDF2_ITERATIONS = 310_000
_secret: bytes | None = None


def configure_secret(storage_dir: Path) -> None:
    global _secret
    env_secret = os.getenv("DERMAI_AUTH_SECRET")
    if os.getenv("DERMAI_ENV", "development").strip().lower() == "production" and not env_secret:
        raise RuntimeError("Set DERMAI_AUTH_SECRET from the hosting provider's secret manager in production.")
    if env_secret:
        if len(env_secret) < 32:
            raise RuntimeError("DERMAI_AUTH_SECRET must contain at least 32 characters.")
        _secret = env_secret.encode("utf-8")
        return
    key_path = storage_dir / ".auth-secret"
    try:
        fd = os.open(key_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    except FileExistsError:
        _secret = key_path.read_bytes()
    else:
        with os.fdopen(fd, "wb") as key_file:
            key_file.write(secrets.token_bytes(48))
        _secret = key_path.read_bytes()


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${_b64(salt)}${_b64(digest)}"


def verify_password(password: str, encoded: str) -> bool:
    try:
        algorithm, iterations, salt, expected = encoded.split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return False
        actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), _unb64(salt), int(iterations))
        return hmac.compare_digest(actual, _unb64(expected))
    except (ValueError, TypeError):
        return False


def issue_token(user_id: str) -> str:
    if _secret is None:
        raise RuntimeError("Authentication signing key has not been initialized.")
    header = _b64(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
    payload = _b64(json.dumps({"sub": user_id, "exp": int(time.time()) + TOKEN_TTL_SECONDS}, separators=(",", ":")).encode())
    signing_input = f"{header}.{payload}".encode("ascii")
    signature = _b64(hmac.new(_secret, signing_input, hashlib.sha256).digest())
    return f"{header}.{payload}.{signature}"


def read_token(token: str) -> str | None:
    if _secret is None:
        return None
    try:
        header, payload, signature = token.split(".", 2)
        data = json.loads(_unb64(payload))
        expected = _b64(hmac.new(_secret, f"{header}.{payload}".encode("ascii"), hashlib.sha256).digest())
        if not hmac.compare_digest(signature, expected) or int(data["exp"]) <= int(time.time()):
            return None
        user_id = data.get("sub")
        return user_id if isinstance(user_id, str) and user_id else None
    except (ValueError, KeyError, TypeError, json.JSONDecodeError):
        return None


def valid_email(email: str) -> bool:
    return len(email) <= 254 and bool(re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email))


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _unb64(data: str) -> bytes:
    return base64.urlsafe_b64decode(data + "=" * (-len(data) % 4))
