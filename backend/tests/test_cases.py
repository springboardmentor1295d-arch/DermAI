"""Health, case management, image upload, ownership, failure handling, persistence."""
import hashlib
from dataclasses import replace

from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app import routes as routes_module
from app.main import create_app
from app.models import Case, CaseImage, Role
from app.storage import LocalStorage, StorageError
from tests.conftest import (count_rows, create_case, error_code, make_image, upload)
from sqlalchemy import select


# ---------- health and roles ----------
def test_health_ok(client):
    r = client.get("/health")
    assert r.status_code == 200 and r.json() == {"status": "ok", "database": "ok", "storage": "ok"}


def test_health_reports_database_down(client, monkeypatch):
    def boom(self, *args, **kwargs):
        raise OperationalError("SELECT 1", {}, Exception("db down"))
    monkeypatch.setattr(Session, "execute", boom)
    r = client.get("/health")
    assert r.status_code == 503 and r.json()["database"] == "down"


def test_roles_are_seeded(client):
    with client.app.state.session_factory() as session:
        names = set(session.scalars(select(Role.name)))
    assert names == {"patient", "clinician", "researcher", "ml_engineer", "admin"}


# ---------- create / list / retrieve ----------
def test_create_case_then_retrieve_it(client, alice):
    r = client.post("/api/v1/cases", headers=alice)
    assert r.status_code == 201
    body = r.json()
    assert body["status"] == "created" and body["images"] == []
    got = client.get(f"/api/v1/cases/{body['case_id']}", headers=alice)
    assert got.status_code == 200 and got.json()["case_id"] == body["case_id"]


def test_list_shows_only_my_cases(client, alice, bob):
    mine = create_case(client, alice)
    create_case(client, bob)
    ids = [c["case_id"] for c in client.get("/api/v1/cases", headers=alice).json()]
    assert ids == [mine]


def test_unknown_case_is_404_and_malformed_id_is_422(client, alice):
    r = client.get("/api/v1/cases/3f2b8c1e-5d4a-4b7e-9a10-2c6d8e0f1a23", headers=alice)
    assert r.status_code == 404 and error_code(r) == "case_not_found"
    r = client.get("/api/v1/cases/not-a-uuid", headers=alice)
    assert r.status_code == 422 and error_code(r) == "request_invalid"


# ---------- upload: success ----------
def test_upload_png_to_case_and_verify_file_and_record(client, alice, settings):
    case_id = create_case(client, alice)
    data = make_image("PNG")
    r = upload(client, alice, case_id, data, name="C:\\Users\\Jane Doe\\arm.png")
    assert r.status_code == 201
    body = r.json()
    assert body["case_status"] == "uploaded" and "No analysis" in body["message"] and "prediction" not in body
    img = body["image"]
    assert img["width"] == 300 and img["content_type"] == "image/png" and img["stored_file_present"] is True
    assert img["original_filename"] == "arm.png"                      # folders and the user name were stripped
    assert img["sha256"] == hashlib.sha256(data).hexdigest()
    # the case now lists the image, and the stored bytes are exactly what was uploaded
    case = client.get(f"/api/v1/cases/{case_id}", headers=alice).json()
    assert case["status"] == "uploaded" and case["images"][0]["image_id"] == img["image_id"]
    stored = client.get(f"/api/v1/cases/{case_id}/images/{img['image_id']}/content", headers=alice)
    assert stored.status_code == 200 and stored.content == data and stored.headers["content-type"] == "image/png"
    on_disk = list((settings.storage_dir / "cases" / case_id).iterdir())
    assert len(on_disk) == 1 and on_disk[0].read_bytes() == data


def test_upload_jpeg(client, alice):
    case_id = create_case(client, alice)
    r = upload(client, alice, case_id, make_image("JPEG"), "lesion.jpg", "image/jpeg")
    assert r.status_code == 201 and r.json()["image"]["content_type"] == "image/jpeg"


# ---------- upload: rejected input ----------
def test_corrupted_image_rejected(client, alice):
    case_id = create_case(client, alice)
    data = make_image("PNG")
    r = upload(client, alice, case_id, data[: len(data) // 2])
    assert r.status_code == 422 and error_code(r) == "corrupted_image"
    assert count_rows(client, CaseImage) == 0


def test_text_with_image_content_type_rejected(client, alice):
    r = upload(client, alice, create_case(client, alice), b"not an image at all" * 100)
    assert r.status_code == 422 and error_code(r) == "invalid_image"


def test_unsupported_content_type_rejected(client, alice):
    r = upload(client, alice, create_case(client, alice), b"hello", "notes.txt", "text/plain")
    assert r.status_code == 415 and error_code(r) == "unsupported_media_type"


def test_gif_labelled_as_png_rejected(client, alice):
    r = upload(client, alice, create_case(client, alice), make_image("GIF"))
    assert r.status_code == 415 and error_code(r) == "unsupported_image_format"


def test_oversized_file_rejected(settings):
    small = replace(settings, max_upload_bytes=50_000)
    with TestClient(create_app(small), raise_server_exceptions=False) as c:
        from tests.conftest import auth_headers
        headers = auth_headers(c, "big@example.com")
        r = upload(c, headers, create_case(c, headers), make_image("PNG"))
        assert r.status_code == 413 and error_code(r) == "file_too_large"
        assert count_rows(c, CaseImage) == 0


def test_empty_and_too_small_files_rejected(client, alice):
    case_id = create_case(client, alice)
    assert error_code(upload(client, alice, case_id, b"")) == "empty_file"
    r = upload(client, alice, case_id, make_image("PNG", size=(50, 50)))
    assert r.status_code == 422 and error_code(r) == "image_too_small"


def test_missing_file_field_gives_controlled_error(client, alice):
    case_id = create_case(client, alice)
    r = client.post(f"/api/v1/cases/{case_id}/images", headers=alice)
    assert r.status_code == 422 and error_code(r) == "request_invalid"


# ---------- case-level authorization (enforced by the backend) ----------
def test_other_users_cannot_read_a_case(client, alice, bob):
    case_id = create_case(client, alice)
    r = client.get(f"/api/v1/cases/{case_id}", headers=bob)
    assert r.status_code == 404 and error_code(r) == "case_not_found"  # same answer as "does not exist"


def test_other_users_cannot_upload_to_or_download_from_my_case(client, alice, bob):
    case_id = create_case(client, alice)
    image_id = upload(client, alice, case_id, make_image("PNG")).json()["image"]["image_id"]
    assert upload(client, bob, case_id, make_image("PNG")).status_code == 404
    assert count_rows(client, CaseImage) == 1                          # bob's upload saved nothing
    r = client.get(f"/api/v1/cases/{case_id}/images/{image_id}/content", headers=bob)
    assert r.status_code == 404
    assert client.get(f"/api/v1/cases/{case_id}/images/{image_id}/content", headers=alice).status_code == 200


def test_unknown_image_id_is_404(client, alice):
    case_id = create_case(client, alice)
    r = client.get(f"/api/v1/cases/{case_id}/images/3f2b8c1e-5d4a-4b7e-9a10-2c6d8e0f1a23/content", headers=alice)
    assert r.status_code == 404 and error_code(r) == "image_not_found"


# ---------- other controlled errors ----------
def test_unknown_route_and_wrong_method_use_error_format(client):
    r = client.get("/nope")
    assert r.status_code == 404 and error_code(r) == "not_found"
    r = client.delete("/api/v1/cases")
    assert r.status_code == 405 and error_code(r) == "method_not_allowed"


# ---------- failures must never look like success ----------
def test_storage_failure_returns_503_and_saves_nothing(client, alice, monkeypatch):
    case_id = create_case(client, alice)
    def boom(self, key, data):
        raise StorageError("disk full")
    monkeypatch.setattr(LocalStorage, "save", boom)
    r = upload(client, alice, case_id, make_image("PNG"))
    assert r.status_code == 503 and error_code(r) == "storage_unavailable"
    assert count_rows(client, CaseImage) == 0
    assert client.get(f"/api/v1/cases/{case_id}", headers=alice).json()["status"] == "created"


def test_database_failure_returns_503_and_removes_the_stored_file(client, alice, settings, monkeypatch):
    case_id = create_case(client, alice)
    def boom(self):
        raise OperationalError("COMMIT", {}, Exception("db down"))
    monkeypatch.setattr(Session, "commit", boom)
    r = upload(client, alice, case_id, make_image("PNG"))
    assert r.status_code == 503 and error_code(r) == "database_unavailable"
    assert list(settings.storage_dir.rglob("*.png")) == []             # no orphan file
    assert count_rows(client, CaseImage) == 0


def test_unexpected_error_does_not_leak_details(client, alice, monkeypatch):
    case_id = create_case(client, alice)
    def boom(*args, **kwargs):
        raise RuntimeError("secret internal detail")
    monkeypatch.setattr(routes_module, "validate_image_bytes", boom)
    r = upload(client, alice, case_id, make_image("PNG"))
    assert r.status_code == 500 and error_code(r) == "internal_error"
    assert "secret" not in r.text and "RuntimeError" not in r.text


# ---------- persistence across a restart ----------
def test_user_case_image_and_file_persist_after_restart(settings):
    from tests.conftest import auth_headers
    data = make_image("PNG")
    with TestClient(create_app(settings)) as first:
        headers = auth_headers(first, "persist@example.com")
        case_id = create_case(first, headers)
        image_id = upload(first, headers, case_id, data).json()["image"]["image_id"]
    with TestClient(create_app(settings)) as second:                    # brand-new app, same database and storage
        got = second.get(f"/api/v1/cases/{case_id}", headers=headers)    # the old token still works
        assert got.status_code == 200 and got.json()["images"][0]["stored_file_present"] is True
        content = second.get(f"/api/v1/cases/{case_id}/images/{image_id}/content", headers=headers)
        assert content.content == data
