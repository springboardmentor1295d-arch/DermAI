"""Password hashing with scrypt (a memory-hard algorithm in Python's standard library).

Stored format:  scrypt$N$r$p$salt$hash   (parameters travel with the hash, so the cost can be raised later).
Parameters follow OWASP's published scrypt options (N=2^15, r=8, p=3). Only the hash is stored, never the password.
"""
import base64
import hashlib
import hmac
import os

SCRYPT_PARAMS = {"n": 2 ** 15, "r": 8, "p": 3}
_MAXMEM = 128 * 1024 * 1024
_DUMMY_HASH: str | None = None


def _b64(raw: bytes) -> str:
    return base64.b64encode(raw).decode("ascii")


def _unb64(text: str) -> bytes:
    return base64.b64decode(text.encode("ascii"), validate=True)


def hash_password(password: str) -> str:
    n, r, p = SCRYPT_PARAMS["n"], SCRYPT_PARAMS["r"], SCRYPT_PARAMS["p"]
    salt = os.urandom(16)
    digest = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=n, r=r, p=p, maxmem=_MAXMEM, dklen=32)
    return f"scrypt${n}${r}${p}${_b64(salt)}${_b64(digest)}"


def verify_password(password: str, stored: str) -> bool:
    try:
        scheme, n, r, p, salt, expected = stored.split("$")
        if scheme != "scrypt":
            return False
        expected_bytes = _unb64(expected)
        digest = hashlib.scrypt(password.encode("utf-8"), salt=_unb64(salt), n=int(n), r=int(r), p=int(p),
                                maxmem=_MAXMEM, dklen=len(expected_bytes))
    except (ValueError, TypeError):
        return False
    return hmac.compare_digest(digest, expected_bytes)


def dummy_hash() -> str:
    """A valid hash used when the e-mail is unknown, so a login attempt costs the same time either way."""
    global _DUMMY_HASH
    if _DUMMY_HASH is None:
        _DUMMY_HASH = hash_password(base64.b64encode(os.urandom(12)).decode("ascii"))
    return _DUMMY_HASH
