"""API tests for image quality: the pre-upload check, the recapture workflow at upload, persistence, schema upgrade.
(These need the web framework; run them with `python -m pytest`.)"""
import io
from dataclasses import replace

import numpy as np
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine, inspect, text

from app.db import upgrade_schema
from app.main import create_app
from app.models import Case, CaseImage
from tests.conftest import auth_headers, count_rows, create_case, error_code, make_image, upload


def png(arr_or_im):
    im = arr_or_im if isinstance(arr_or_im, Image.Image) else Image.fromarray(arr_or_im, "RGB")
    buf = io.BytesIO(); im.save(buf, format="PNG")
    return buf.getvalue()


def noise(low=0, high=255, size=(300, 300)):
    return np.random.default_rng(3).integers(low, high + 1, (size[1], size[0], 3), dtype=np.uint8)


def dark_png():
    return png(noise(0, 40))                       # very dark: poor_quality (possible_underexposure)


def half_black_png():
    arr = noise(); arr[:, :180] = 0                # 60 % black: acceptable_quality (large_dark_region)
    return png(arr)


def check(client, headers, data, name="photo.png", content_type="image/png"):
    return client.post("/api/v1/images/quality-check", headers=headers, files={"file": (name, data, content_type)})


# ---------------- pre-upload quality check ----------------
def test_quality_check_requires_login(client):
    r = client.post("/api/v1/images/quality-check", files={"file": ("a.png", make_image(), "image/png")})
    assert r.status_code == 401


def test_quality_check_reports_good_image_and_stores_nothing(client, alice):
    r = check(client, alice, make_image("PNG"))
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "good_quality" and body["analysis_allowed"] is True and body["recapture_recommended"] is False
    assert body["rules"]["thresholds_calibrated"] is False and "prediction" not in body
    assert count_rows(client, CaseImage) == 0 and count_rows(client, Case) == 0


def test_quality_check_poor_image_asks_for_recapture(client, alice):
    body = check(client, alice, dark_png()).json()
    assert body["status"] == "poor_quality" and body["recapture_recommended"] is True and body["analysis_allowed"] is False
    assert "possible_underexposure" in [i["code"] for i in body["issues"]] and body["advice"]


def test_quality_check_reports_unusable_files_as_invalid_not_as_errors(client, alice):
    for data, code in ((b"this is not an image", "invalid_image"), (b"", "empty_file")):
        r = check(client, alice, data)
        assert r.status_code == 200 and r.json()["status"] == "invalid" and r.json()["issues"][0]["code"] == code


def test_quality_check_oversized_file_is_invalid(client, alice):
    r = check(client, alice, b"\x89PNG" + bytes(2 * 1024 * 1024))          # larger than the 1 MB test limit
    assert r.status_code == 200 and r.json()["issues"][0]["code"] == "file_too_large"


# ---------------- recapture workflow at upload ----------------
def test_poor_quality_upload_is_rejected_with_the_report_and_nothing_is_stored(client, alice, settings):
    case_id = create_case(client, alice)
    r = upload(client, alice, case_id, dark_png())
    assert r.status_code == 422 and error_code(r) == "poor_image_quality"
    report = r.json()["error"]["details"][0]
    assert report["status"] == "poor_quality" and report["recapture_recommended"] is True
    assert count_rows(client, CaseImage) == 0
    assert not list(settings.storage_dir.rglob("*.png"))                  # no file was kept
    assert client.get(f"/api/v1/cases/{case_id}", headers=alice).json()["status"] == "created"   # the case did not advance


def test_a_good_image_can_replace_a_rejected_one_in_the_same_case(client, alice):
    case_id = create_case(client, alice)
    assert upload(client, alice, case_id, dark_png()).status_code == 422
    r = upload(client, alice, case_id, make_image("PNG"))
    assert r.status_code == 201 and r.json()["image"]["quality"]["status"] == "good_quality"
    assert r.json()["recapture_recommended"] is False


def test_acceptable_image_is_stored_with_its_quality_report_and_persists(client, alice):
    case_id = create_case(client, alice)
    r = upload(client, alice, case_id, half_black_png())
    assert r.status_code == 201
    body = r.json()
    assert body["image"]["quality"]["status"] == "acceptable_quality" and body["recapture_recommended"] is False
    assert "minor issues" in body["message"] and "No analysis has been run" in body["message"]
    again = client.get(f"/api/v1/cases/{case_id}", headers=alice).json()["images"][0]["quality"]
    assert again["status"] == "acceptable_quality" and again["issues"][0]["code"] == "large_dark_region"


def test_flag_only_policy_stores_a_poor_image_but_flags_it(settings):
    flag_settings = replace(settings, quality_policy="flag_only")
    with TestClient(create_app(flag_settings), raise_server_exceptions=False) as c:
        headers = auth_headers(c, "alice@example.com")
        case_id = create_case(c, headers)
        r = upload(c, headers, case_id, dark_png())
        assert r.status_code == 201
        assert r.json()["recapture_recommended"] is True and r.json()["image"]["quality"]["status"] == "poor_quality"
        assert count_rows(c, CaseImage) == 1


def test_quality_thresholds_come_from_settings(settings):
    from app.image_quality import QualityConfig
    lenient = replace(settings, quality=QualityConfig(underexposed_below=1.0, overexposed_above=254.0, blur_poor_below=0.0,
                                                      blur_warn_below=0.0, low_contrast_below=0.0))
    with TestClient(create_app(lenient), raise_server_exceptions=False) as c:
        headers = auth_headers(c, "alice@example.com")
        r = upload(c, headers, create_case(c, headers), dark_png())           # no longer "too dark" under these settings
        assert r.status_code == 201


# ---------------- an old development database is upgraded in place ----------------
def test_upgrade_schema_adds_the_quality_columns_to_an_old_database(tmp_path):
    engine = create_engine(f"sqlite:///{(tmp_path / 'old.db').as_posix()}")
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE case_images (id VARCHAR(36) PRIMARY KEY, case_id VARCHAR(36), sha256 VARCHAR(64))"))
    upgrade_schema(engine)
    columns = {c["name"] for c in inspect(engine).get_columns("case_images")}
    assert {"quality_status", "quality_json"} <= columns
    upgrade_schema(engine)                                                      # running it again changes nothing
    assert {c["name"] for c in inspect(engine).get_columns("case_images")} == columns
