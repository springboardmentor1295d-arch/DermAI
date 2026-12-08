import io
import os

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import func, select

from app import passwords
from app.config import Settings
from app.main import create_app
from app.models import Case, CaseImage

SECRET = "test-secret-key-0123456789-0123456789-abcdef"
PASSWORD = "correct horse battery"


@pytest.fixture(autouse=True)
def fast_password_hashing(monkeypatch):
    """Real scrypt costs ~0.5 s per hash; tests use cheap parameters (production values are tested in test_security)."""
    monkeypatch.setattr(passwords, "SCRYPT_PARAMS", {"n": 2 ** 10, "r": 8, "p": 1})


def make_image(fmt="PNG", size=(300, 300)):
    im = Image.frombytes("RGB", size, os.urandom(size[0] * size[1] * 3))
    buf = io.BytesIO()
    im.save(buf, format=fmt)
    return buf.getvalue()


@pytest.fixture
def settings(tmp_path):
    return Settings(database_url=f"sqlite:///{(tmp_path / 'test.db').as_posix()}", storage_dir=tmp_path / "storage",
                    max_upload_bytes=1024 * 1024, min_side_px=100, max_pixels=50_000_000,
                    secret_key=SECRET, token_minutes=60, cors_origins=())


@pytest.fixture
def client(settings):
    # raise_server_exceptions=False lets us see the real 500 response a client would get
    with TestClient(create_app(settings), raise_server_exceptions=False) as c:
        yield c


def register(client, email, password=PASSWORD):
    return client.post("/api/v1/auth/register", json={"email": email, "password": password})


def login(client, email, password=PASSWORD):
    return client.post("/api/v1/auth/login", data={"username": email, "password": password})


def auth_headers(client, email, password=PASSWORD):
    assert register(client, email, password).status_code == 201
    token = login(client, email, password).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def alice(client):
    return auth_headers(client, "alice@example.com")


@pytest.fixture
def bob(client):
    return auth_headers(client, "bob@example.com")


def create_case(client, headers):
    r = client.post("/api/v1/cases", headers=headers)
    assert r.status_code == 201, r.text
    return r.json()["case_id"]


def upload(client, headers, case_id, data, name="lesion.png", content_type="image/png"):
    return client.post(f"/api/v1/cases/{case_id}/images", headers=headers,
                       files={"file": (name, data, content_type)})


def count_rows(client, model):
    with client.app.state.session_factory() as session:
        return session.scalar(select(func.count()).select_from(model))


def error_code(response):
    return response.json()["error"]["code"]
