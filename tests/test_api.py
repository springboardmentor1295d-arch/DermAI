
import json
from io import BytesIO
from uuid import uuid4

from fastapi.testclient import TestClient
from PIL import Image

from unittest.mock import patch

from dermai import main as main_module


from dermai.main import app
from dermai.database import create_prediction, create_user, get_user_by_id

client = TestClient(app)


def make_test_image():
    buffer = BytesIO()
    Image.new("RGB", (100, 100), (180, 120, 100)).save(
        buffer, format="JPEG"
    )
    return buffer.getvalue()


def test_admin_model_performance_returns_only_retained_models(
    tmp_path, monkeypatch,
):
    model_dir = tmp_path / "reports" / "model"
    model_dir.mkdir(parents=True)
    reports = [
        ("mobilenetv3_large", "MobileNetV3-Large", 0.64),
        ("efficientnet_b0", "EfficientNet-B0", 0.71),
    ]
    for architecture, model_name, accuracy in reports:
        (model_dir / f"{architecture}_test_metrics.json").write_text(
            json.dumps({
                "model": architecture,
                "architecture": architecture,
                "accuracy": accuracy,
                "macro_precision": 0.6,
                "macro_recall": 0.61,
                "macro_sensitivity": 0.61,
                "macro_f1": 0.59,
                "macro_auc_roc_ovr": 0.89,
                "checkpoint_epoch": 7,
                "test_images": 346,
            }),
            encoding="utf-8",
        )
        (model_dir / f"{architecture}_test_confusion_matrix.csv").write_text(
            "true/predicted,ACK\nACK,1\n",
            encoding="utf-8",
        )
    monkeypatch.setattr(main_module, "PROJECT_ROOT", tmp_path)

    results = main_module.model_performance(current_user={})

    assert [result["model"] for result in results] == [
        "MobileNetV3-Large",
        "EfficientNet-B0",
    ]
    assert [result["accuracy"] for result in results] == [0.64, 0.71]
    assert [result["selected"] for result in results] == [False, True]
    assert results[0]["confusion_matrix"] == [
        ["true/predicted", "ACK"],
        ["ACK", "1"],
    ]


def register_user(email=None, password="TestPassword123!"):
    if email is None:
        email = f"test-{uuid4().hex}@example.com"

    response = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": password},
    )
    return response


def login_user(email, password="TestPassword123!"):
    response = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    return response


def create_authenticated_user():
    email = f"test-{uuid4().hex}@example.com"
    registration = register_user(email)

    assert registration.status_code == 201

    login = login_user(email)
    assert login.status_code == 200

    token = login.json()["access_token"]
    return {
        "user_id": registration.json()["user_id"],
        "email": email,
        "headers": {"Authorization": f"Bearer {token}"},
    }


def upload_test_image(headers):
    return client.post(
        "/api/v1/images/upload",
        headers=headers,
        files={
            "file": (
                "test.jpg",
                make_test_image(),
                "image/jpeg",
            )
        },
    )


def test_health_check():
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_user_registration():
    response = register_user()

    assert response.status_code == 201
    assert response.json()["user_id"]
    assert response.json()["email"].endswith("@example.com")
    assert response.json()["role"] == "patient"


def test_registration_rejects_privileged_role():
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": f"privilege-attempt-{uuid4().hex}@example.com",
            "password": "Password123!",
            "role": "admin",
        },
    )

    assert response.status_code == 422


def test_patient_registration_persists_name_and_role():
    email = f"patient-{uuid4().hex}@example.com"
    response = client.post(
        "/api/v1/auth/register",
        json={
            "display_name": "Test Patient",
            "email": email,
            "password": "Password123!",
            "role": "patient",
        },
    )

    assert response.status_code == 201
    user = get_user_by_id(response.json()["user_id"])
    assert user["display_name"] == "Test Patient"
    assert user["role"] == "patient"
    assert user["approval_status"] == "approved"


def test_clinician_registration_requires_approval_and_login_is_blocked():
    email = f"clinician-{uuid4().hex}@example.com"
    registration = client.post(
        "/api/v1/auth/register",
        json={
            "display_name": "Test Clinician",
            "email": email,
            "password": "Password123!",
            "role": "clinician",
        },
    )

    assert registration.status_code == 201
    user = get_user_by_id(registration.json()["user_id"])
    assert user["role"] == "clinician"
    assert user["approval_status"] == "pending"
    assert login_user(email, "Password123!").status_code == 403
    pending_token = main_module.create_access_token(user["user_id"])
    protected_profile = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {pending_token}"},
    )
    assert protected_profile.status_code == 403


def test_admin_can_approve_pending_clinician():
    email = f"clinician-{uuid4().hex}@example.com"
    registration = client.post(
        "/api/v1/auth/register",
        json={
            "display_name": "Approved Clinician",
            "email": email,
            "password": "Password123!",
            "role": "clinician",
        },
    )
    assert registration.status_code == 201

    admin_email = f"admin-{uuid4().hex}@example.com"
    create_user(
        str(uuid4()),
        admin_email,
        main_module.password_hash.hash("AdminPassword123!"),
        role="admin",
        display_name="Test Admin",
    )
    admin_login = login_user(admin_email, "AdminPassword123!")
    assert admin_login.status_code == 200
    admin_headers = {
        "Authorization": f"Bearer {admin_login.json()['access_token']}"
    }

    approval = client.post(
        f"/api/v1/admin/clinicians/{registration.json()['user_id']}/approve",
        headers=admin_headers,
    )

    assert approval.status_code == 200
    assert approval.json()["approval_status"] == "approved"
    assert login_user(email, "Password123!").status_code == 200


def test_registration_rejects_weak_password():
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": f"weak-{uuid4().hex}@example.com",
            "password": "weakpass",
            "role": "patient",
        },
    )

    assert response.status_code == 400


def test_duplicate_registration_rejected():
    email = f"duplicate-{uuid4().hex}@example.com"

    first = register_user(email)
    second = register_user(email)

    assert first.status_code == 201
    assert second.status_code == 409


def test_login_returns_access_token():
    user = create_authenticated_user()
    response = login_user(user["email"])

    assert response.status_code == 200
    assert response.json()["access_token"]
    assert response.json()["token_type"].lower() == "bearer"
    assert response.json()["expires_in"] > 0


def test_invalid_login_rejected():
    user = create_authenticated_user()

    response = login_user(user["email"], "WrongPassword123!")

    assert response.status_code == 401


def test_upload_requires_authentication():
    response = client.post(
        "/api/v1/images/upload",
        files={
            "file": (
                "test.jpg",
                make_test_image(),
                "image/jpeg",
            )
        },
    )

    assert response.status_code == 401


def test_valid_image_upload():
    user = create_authenticated_user()
    response = upload_test_image(user["headers"])

    assert response.status_code == 200
    assert response.json()["status"] == "UPLOADED"
    assert response.json()["format"] == "JPEG"
    assert response.json()["width"] == 100
    assert response.json()["height"] == 100
    assert "case_id" in response.json()
    assert "No disease prediction was performed" in response.json()["message"]


def test_prediction_is_persisted_for_owned_case():
    user = create_authenticated_user()
    upload = upload_test_image(user["headers"])
    assert upload.status_code == 200
    case_id = upload.json()["case_id"]

    with patch.object(
        main_module,
        "predict_image",
        return_value={
            "model_name": "EfficientNet-B0",
            "predicted_class": "MEL",
            "confidence": 0.812345,
        },
    ):
        response = client.post(
            f"/api/v1/cases/{case_id}/predict",
            headers=user["headers"],
        )

    assert response.status_code == 200
    assert response.json()["predicted_class"] == "MEL"
    history = client.get(
        "/api/v1/predictions",
        headers=user["headers"],
    )
    assert history.status_code == 200
    assert history.json()[0]["case_id"] == case_id


def test_corrupt_image_rejected():
    user = create_authenticated_user()

    response = client.post(
        "/api/v1/images/upload",
        headers=user["headers"],
        files={
            "file": (
                "corrupt.jpg",
                b"this is not a valid image",
                "image/jpeg",
            )
        },
    )

    assert response.status_code == 400


def test_unsupported_type_rejected():
    user = create_authenticated_user()

    response = client.post(
        "/api/v1/images/upload",
        headers=user["headers"],
        files={
            "file": (
                "document.pdf",
                b"%PDF-1.4 test",
                "application/pdf",
            )
        },
    )

    assert response.status_code == 415

def test_empty_image_rejected():
    user = create_authenticated_user()

    response = client.post(
        "/api/v1/images/upload",
        headers=user["headers"],
        files={"file": ("empty.jpg", b"", "image/jpeg")},
    )

    assert response.status_code == 400


def test_oversized_image_rejected():
    user = create_authenticated_user()

    oversized_content = b"x" * (5 * 1024 * 1024 + 1)

    response = client.post(
        "/api/v1/images/upload",
        headers=user["headers"],
        files={
            "file": (
                "oversized.jpg",
                oversized_content,
                "image/jpeg",
            )
        },
    )

    assert response.status_code == 413


def test_declared_format_must_match_actual_format():
    user = create_authenticated_user()

    # This contains a real JPEG image but declares itself as PNG.
    response = client.post(
        "/api/v1/images/upload",
        headers=user["headers"],
        files={
            "file": (
                "mismatch.png",
                make_test_image(),
                "image/png",
            )
        },
    )

    assert response.status_code == 415



def test_case_and_image_can_be_retrieved_by_owner():
    user = create_authenticated_user()
    upload = upload_test_image(user["headers"])

    assert upload.status_code == 200
    case_id = upload.json()["case_id"]

    case_response = client.get(
        f"/api/v1/cases/{case_id}",
        headers=user["headers"],
    )

    assert case_response.status_code == 200
    assert case_response.json()["case_id"] == case_id
    assert case_response.json()["status"] == "UPLOADED"
    assert case_response.json()["format"] == "JPEG"
    assert case_response.json()["width"] == 100
    assert case_response.json()["height"] == 100
    assert case_response.json()["created_at"]

    image_response = client.get(
        f"/api/v1/cases/{case_id}/image",
        headers=user["headers"],
    )

    assert image_response.status_code == 200
    assert image_response.headers["content-type"] == "image/jpeg"
    assert image_response.content == make_test_image()


def test_another_user_cannot_access_case_or_image():
    owner = create_authenticated_user()
    another_user = create_authenticated_user()

    upload = upload_test_image(owner["headers"])
    assert upload.status_code == 200

    case_id = upload.json()["case_id"]

    case_response = client.get(
        f"/api/v1/cases/{case_id}",
        headers=another_user["headers"],
    )

    image_response = client.get(
        f"/api/v1/cases/{case_id}/image",
        headers=another_user["headers"],
    )

    assert case_response.status_code == 404
    assert image_response.status_code == 404


def test_invalid_token_rejected():
    response = client.get(
        f"/api/v1/cases/{uuid4()}",
        headers={"Authorization": "Bearer invalid-token"},
    )

    assert response.status_code == 401


def test_case_and_image_retrieval_require_authentication():
    user = create_authenticated_user()
    upload = upload_test_image(user["headers"])
    assert upload.status_code == 200

    case_id = upload.json()["case_id"]

    case_response = client.get(f"/api/v1/cases/{case_id}")
    image_response = client.get(f"/api/v1/cases/{case_id}/image")

    assert case_response.status_code == 401
    assert image_response.status_code == 401


def test_unknown_case_returns_404_for_owner():
    user = create_authenticated_user()
    unknown_id = str(uuid4())

    case_response = client.get(
        f"/api/v1/cases/{unknown_id}",
        headers=user["headers"],
    )
    image_response = client.get(
        f"/api/v1/cases/{unknown_id}/image",
        headers=user["headers"],
    )

    assert case_response.status_code == 404
    assert image_response.status_code == 404

def test_database_failure_removes_saved_image():
    user = create_authenticated_user()

    with patch.object(
        main_module,
        "UPLOAD_DIR",
        main_module.UPLOAD_DIR / "security_test_temp",
    ):
        upload_dir = main_module.UPLOAD_DIR
        upload_dir.mkdir(parents=True, exist_ok=True)

        try:
            with patch.object(
                main_module,
                "create_case",
                side_effect=RuntimeError("Simulated database failure"),
            ):
                response = client.post(
                    "/api/v1/images/upload",
                    headers=user["headers"],
                    files={
                        "file": (
                            "test.jpg",
                            make_test_image(),
                            "image/jpeg",
                        )
                    },
                )

            assert response.status_code == 500
            assert list(upload_dir.iterdir()) == []
        finally:
            # Remove only the temporary test directory.
            if upload_dir.exists():
                for path in upload_dir.iterdir():
                    if path.is_file():
                        path.unlink()
                upload_dir.rmdir()

def test_gradcam_requires_authentication():
    response = client.get(
        f"/api/v1/cases/{uuid4()}/gradcam"
    )

    assert response.status_code == 401


def test_gradcam_returns_png_for_owned_case():
    user = create_authenticated_user()
    upload = upload_test_image(user["headers"])

    assert upload.status_code == 200
    case_id = upload.json()["case_id"]

    fake_result = {
        "image": Image.new("RGB", (100, 100), (255, 0, 0)),
        "predicted_class": "MEL",
        "explanation": "Test Grad-CAM explanation.",
    }

    with patch.object(
        main_module,
        "generate_gradcam",
        return_value=fake_result,
    ):
        response = client.get(
            f"/api/v1/cases/{case_id}/gradcam",
            headers=user["headers"],
        )

    assert response.status_code == 200
    assert response.headers["content-type"] == "image/png"

    returned_image = Image.open(BytesIO(response.content))
    assert returned_image.format == "PNG"
    assert returned_image.size == (100, 100)


def test_gradcam_rejects_another_users_case():
    owner = create_authenticated_user()
    another_user = create_authenticated_user()

    upload = upload_test_image(owner["headers"])
    assert upload.status_code == 200

    case_id = upload.json()["case_id"]

    with patch.object(main_module, "generate_gradcam") as mock_gradcam:
        response = client.get(
            f"/api/v1/cases/{case_id}/gradcam",
            headers=another_user["headers"],
        )

    assert response.status_code == 404
    mock_gradcam.assert_not_called()


def create_case_with_prediction(headers):
    upload = upload_test_image(headers)
    assert upload.status_code == 200
    case_id = upload.json()["case_id"]
    create_prediction(
        prediction_id=str(uuid4()),
        case_id=case_id,
        model_name="EfficientNet-B0",
        predicted_class="MEL",
        confidence=0.812345,
    )
    return case_id


def test_case_report_pdf_download_for_owned_case():
    user = create_authenticated_user()
    case_id = create_case_with_prediction(user["headers"])

    with patch.object(
        main_module,
        "generate_gradcam",
        side_effect=FileNotFoundError("test model unavailable"),
    ):
        response = client.get(
            f"/api/v1/cases/{case_id}/report/pdf",
            headers=user["headers"],
        )

    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert response.headers["content-disposition"].endswith(
        f'DermAI_Report_{case_id}.pdf"'
    )
    assert response.content.startswith(b"%PDF")
    assert b"Skin Image Analysis Report" in response.content


def test_case_report_pdf_requires_authentication():
    response = client.get(f"/api/v1/cases/{uuid4()}/report/pdf")

    assert response.status_code == 401


def test_case_report_pdf_rejects_another_users_case():
    owner = create_authenticated_user()
    another_user = create_authenticated_user()
    case_id = upload_test_image(owner["headers"]).json()["case_id"]

    response = client.get(
        f"/api/v1/cases/{case_id}/report/pdf",
        headers=another_user["headers"],
    )

    assert response.status_code == 404


def test_case_report_pdf_rejects_unknown_case():
    user = create_authenticated_user()

    response = client.get(
        f"/api/v1/cases/{uuid4()}/report/pdf",
        headers=user["headers"],
    )

    assert response.status_code == 404


def test_case_report_pdf_handles_missing_optional_analysis_data():
    user = create_authenticated_user()
    case_id = upload_test_image(user["headers"]).json()["case_id"]

    with (
        patch.object(main_module, "assess_image_quality", return_value={}),
        patch.object(main_module, "detect_lesion", return_value={}),
        patch.object(
            main_module,
            "generate_gradcam",
            side_effect=ValueError("Grad-CAM unavailable"),
        ),
    ):
        response = client.get(
            f"/api/v1/cases/{case_id}/report/pdf",
            headers=user["headers"],
        )

    assert response.status_code == 200
    assert response.content.startswith(b"%PDF")
