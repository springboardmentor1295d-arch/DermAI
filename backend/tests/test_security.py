"""Password hashing and token tests (no web framework needed)."""
from datetime import datetime, timedelta, timezone

import pytest

from app import passwords
from app.tokens import create_access_token, decode_access_token

SECRET = "unit-test-secret-key-0123456789-0123456789"


@pytest.fixture(autouse=True)
def fast_hashing(monkeypatch):
    monkeypatch.setattr(passwords, "SCRYPT_PARAMS", {"n": 2 ** 10, "r": 8, "p": 1})  # tests only


def test_hash_is_not_the_password_and_verifies():
    stored = passwords.hash_password("correct horse battery")
    assert "correct horse" not in stored and stored.startswith("scrypt$")
    assert passwords.verify_password("correct horse battery", stored) is True
    assert passwords.verify_password("wrong password", stored) is False


def test_same_password_gets_different_salts():
    assert passwords.hash_password("same password") != passwords.hash_password("same password")


def test_garbage_stored_hash_is_rejected_not_crashed():
    for bad in ["", "plain", "scrypt$1$2$3$4", "md5$a$b$c$d$e", "scrypt$x$8$1$!!$!!"]:
        assert passwords.verify_password("anything", bad) is False


def test_production_parameters_are_the_documented_ones(monkeypatch):
    monkeypatch.undo()  # restore the real parameters for this one test
    stored = passwords.hash_password("production parameters check")
    assert stored.startswith("scrypt$32768$8$3$")
    assert passwords.verify_password("production parameters check", stored)


def test_token_round_trip():
    token = create_access_token("user-123", secret_key=SECRET, minutes=5)
    assert decode_access_token(token, secret_key=SECRET) == "user-123"


def test_expired_token_is_rejected():
    token = create_access_token("user-123", secret_key=SECRET, minutes=1,
                                now=datetime.now(timezone.utc) - timedelta(hours=1))
    assert decode_access_token(token, secret_key=SECRET) is None


def test_wrong_secret_and_garbage_are_rejected():
    token = create_access_token("user-123", secret_key=SECRET, minutes=5)
    assert decode_access_token(token, secret_key=SECRET + "x") is None
    assert decode_access_token("not.a.token", secret_key=SECRET) is None
    assert decode_access_token(token[:-3] + "abc", secret_key=SECRET) is None
