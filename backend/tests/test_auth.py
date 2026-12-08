"""Login, protected endpoints, and token handling."""
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.models import User
from app.tokens import create_access_token
from tests.conftest import PASSWORD, SECRET, auth_headers, error_code, login, register


def test_register_creates_patient_account_without_leaking_secrets(client):
    r = register(client, "New.User@Example.com")
    assert r.status_code == 201
    body = r.json()
    assert body["email"] == "new.user@example.com" and body["role"] == "patient"
    assert "password" not in r.text and "hash" not in r.text


def test_password_is_stored_only_as_a_hash(client):
    register(client, "carol@example.com")
    with client.app.state.session_factory() as session:
        stored = session.scalar(select(User.password_hash).where(User.email == "carol@example.com"))
    assert stored.startswith("scrypt$") and PASSWORD not in stored


def test_duplicate_email_is_409(client):
    assert register(client, "dup@example.com").status_code == 201
    r = register(client, "DUP@example.com")
    assert r.status_code == 409 and error_code(r) == "email_already_registered"


def test_bad_registration_input_is_422(client):
    assert register(client, "not-an-email").status_code == 422
    r = register(client, "short@example.com", "short")
    assert r.status_code == 422 and error_code(r) == "request_invalid"
    assert "short" not in r.text.replace("short@example.com", "")  # the rejected password is never echoed back


def test_valid_login_returns_a_bearer_token(client):
    register(client, "dave@example.com")
    r = login(client, "dave@example.com")
    assert r.status_code == 200
    assert r.json()["token_type"] == "bearer" and r.json()["access_token"] and r.json()["expires_in"] == 3600


def test_wrong_password_and_unknown_email_look_identical(client):
    register(client, "erin@example.com")
    wrong = login(client, "erin@example.com", "not the password")
    unknown = login(client, "nobody@example.com")
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json() and error_code(wrong) == "invalid_credentials"


def test_missing_login_fields_is_422(client):
    r = client.post("/api/v1/auth/login", data={"username": "x@example.com"})
    assert r.status_code == 422 and error_code(r) == "request_invalid"


def test_protected_endpoints_reject_missing_credentials(client):
    for method, path in [("get", "/api/v1/cases"), ("post", "/api/v1/cases"), ("get", "/api/v1/auth/me"),
                         ("get", "/api/v1/cases/3f2b8c1e-5d4a-4b7e-9a10-2c6d8e0f1a23")]:
        r = getattr(client, method)(path)
        assert r.status_code == 401 and error_code(r) == "not_authenticated", path
        assert r.headers.get("www-authenticate") == "Bearer"


def test_valid_token_reaches_protected_endpoint(client, alice):
    r = client.get("/api/v1/auth/me", headers=alice)
    assert r.status_code == 200 and r.json()["email"] == "alice@example.com"


def test_garbage_tampered_and_wrong_secret_tokens_are_rejected(client, alice):
    good = alice["Authorization"].split(" ")[1]
    with client.app.state.session_factory() as session:
        user_id = session.scalar(select(User.id))
    forged = create_access_token(user_id, secret_key=SECRET + "other", minutes=5)
    for token in ["garbage", good[:-3] + "abc", forged]:
        r = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 401 and error_code(r) == "invalid_token"


def test_expired_token_is_rejected(client, alice):
    with client.app.state.session_factory() as session:
        user_id = session.scalar(select(User.id))
    old = create_access_token(user_id, secret_key=SECRET, minutes=1,
                              now=datetime.now(timezone.utc) - timedelta(hours=2))
    r = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {old}"})
    assert r.status_code == 401 and error_code(r) == "invalid_token"


def test_token_for_a_deleted_or_unknown_user_is_rejected(client):
    ghost = create_access_token("00000000-0000-4000-8000-000000000000", secret_key=SECRET, minutes=5)
    r = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {ghost}"})
    assert r.status_code == 401


def test_deactivated_user_cannot_log_in_or_use_old_token(client):
    headers = auth_headers(client, "frank@example.com")
    with client.app.state.session_factory() as session:
        user = session.scalar(select(User).where(User.email == "frank@example.com"))
        user.is_active = False
        session.commit()
    assert login(client, "frank@example.com").status_code == 401
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 401
