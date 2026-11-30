import csv
from fastapi.responses import FileResponse, Response, StreamingResponse

import os
import json
from datetime import datetime, timedelta, timezone
from typing import Literal

import jwt
from pwdlib import PasswordHash
from pydantic import BaseModel
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from dermai.database import (
    create_audit_log,
    create_case,
    create_prediction,
    create_user,
    approve_clinician,
    get_all_reports,
    get_audit_logs,
    get_case,
    get_all_cases,
    get_cases_for_user,
    get_all_predictions,
    get_prediction_for_case,
    get_predictions_for_user,
    get_connection,
    get_user_by_email,
    get_user_by_id,
    initialize_database,
    review_case,
    update_user_password,
    update_user_profile,
)
from dermai.lesion_detection import detect_lesion
from dermai.quality import assess_image_quality
from dermai.prediction import ARCHITECTURE as PREDICTION_ARCHITECTURE
from dermai.prediction import predict_image
from dermai.explainability import generate_gradcam
from dermai.report_generator import generate_pdf_report
from io import BytesIO
from pathlib import Path
from uuid import uuid4
import os

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, UnidentifiedImageError

app = FastAPI(
    title="DermAI API",
    description="Backend foundation for the DermAI skin-image research prototype.",
    version="0.1.0",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Keep uploaded files outside the source-code directory.
PROJECT_ROOT = Path(__file__).resolve().parents[2]
UPLOAD_DIR = Path(
    os.environ.get(
        "DERMAI_UPLOAD_DIR",
        str(PROJECT_ROOT / "storage" / "uploads"),
    )
)
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
initialize_database()
SECRET_KEY = os.environ.get("DERMAI_SECRET_KEY")

if not SECRET_KEY:
    raise RuntimeError(
        "Set the DERMAI_SECRET_KEY environment variable before starting DermAI."
    )

ALGORITHM = "HS256"
ACCESS_TOKEN_MINUTES = 30

password_hash = PasswordHash.recommended()
bearer_scheme = HTTPBearer(auto_error=False)


class Credentials(BaseModel):
    email: str
    password: str


class Registration(BaseModel):
    email: str
    password: str
    display_name: str = ""
    role: Literal["patient", "clinician"] = "patient"


class ProfileUpdate(BaseModel):
    email: str
    display_name: str = ""


class PasswordUpdate(BaseModel):
    current_password: str
    new_password: str
    confirm_password: str


def audit_event(current_user, action, status="SUCCESS", case_id=None, details=None):
    create_audit_log(
        activity_id=str(uuid4()),
        user_id=current_user["user_id"] if current_user else None,
        role=current_user["role"] if current_user else None,
        action=action,
        status=status,
        case_id=case_id,
        details=details,
    )


def create_access_token(user_id: str):
    expires_at = datetime.now(timezone.utc) + timedelta(
        minutes=ACCESS_TOKEN_MINUTES
    )

    return jwt.encode(
        {"sub": user_id, "exp": expires_at},
        SECRET_KEY,
        algorithm=ALGORITHM,
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
):
    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        payload = jwt.decode(
            credentials.credentials,
            SECRET_KEY,
            algorithms=[ALGORITHM],
        )
        user_id = payload.get("sub")

        if not isinstance(user_id, str) or not user_id:
            raise HTTPException(
                status_code=401,
                detail="Invalid access token.",
            )

    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired access token.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from None

    user = get_user_by_id(user_id)

    if user is None:
        raise HTTPException(
            status_code=401,
            detail="User account not found.",
        )

    if user["role"] == "clinician" and user.get("approval_status") != "approved":
        raise HTTPException(
            status_code=403,
            detail="Clinician account approval is pending.",
        )

    return user


def require_roles(*roles):
    def dependency(current_user: dict = Depends(get_current_user)):
        if current_user["role"] not in roles:
            raise HTTPException(
                status_code=403,
                detail="You are not authorized to access this resource.",
            )
        return current_user

    return dependency
MAX_FILE_SIZE = 5 * 1024 * 1024  # 5 MB
MAX_IMAGE_PIXELS = 20_000_000

ALLOWED_FORMATS = {
    "JPEG": ".jpg",
    "PNG": ".png",
}
ALLOWED_CONTENT_TYPES = {
    "image/jpeg",
    "image/png",
}


@app.get("/health", tags=["System"])
def health_check():
    return {"status": "ok"}


@app.get("/api/v1/auth/me", tags=["Authentication"])
def current_user_profile(current_user: dict = Depends(get_current_user)):
    return {
        "user_id": current_user["user_id"],
        "email": current_user["email"],
        "role": current_user["role"],
        "display_name": current_user.get("display_name") or "",
        "approval_status": current_user.get("approval_status", "approved"),
        "created_at": current_user["created_at"],
    }


@app.patch("/api/v1/auth/profile", tags=["Authentication"])
def update_profile(
    profile: ProfileUpdate,
    current_user: dict = Depends(get_current_user),
):
    email = profile.email.strip().lower()
    if (
        len(email) > 254
        or email.count("@") != 1
        or not email.split("@")[0]
        or "." not in email.split("@")[1]
    ):
        raise HTTPException(status_code=400, detail="Invalid email address.")
    existing = get_user_by_email(email)
    if existing and existing["user_id"] != current_user["user_id"]:
        raise HTTPException(status_code=409, detail="That email is already in use.")
    updated = update_user_profile(
        current_user["user_id"],
        email,
        profile.display_name,
    )
    audit_event(updated, "PROFILE_UPDATED")
    return {
        "user_id": updated["user_id"],
        "email": updated["email"],
        "role": updated["role"],
        "display_name": updated.get("display_name") or "",
        "created_at": updated["created_at"],
    }


@app.post("/api/v1/auth/change-password", tags=["Authentication"])
def change_password(
    password_update: PasswordUpdate,
    current_user: dict = Depends(get_current_user),
):
    if not password_hash.verify(
        password_update.current_password,
        current_user["password_hash"],
    ):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    if len(password_update.new_password) < 8:
        raise HTTPException(
            status_code=400,
            detail="New password must contain at least 8 characters.",
        )
    if password_update.new_password != password_update.confirm_password:
        raise HTTPException(status_code=400, detail="New passwords do not match.")
    update_user_password(
        current_user["user_id"],
        password_hash.hash(password_update.new_password),
    )
    audit_event(current_user, "PASSWORD_CHANGED")
    return {"message": "Password changed successfully."}


@app.post("/api/v1/auth/logout", tags=["Authentication"])
def logout(current_user: dict = Depends(get_current_user)):
    audit_event(current_user, "LOGOUT")
    return {"message": "Logged out successfully."}


@app.post("/api/v1/images/upload", tags=["Images"])
async def upload_image(
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user),
):
    # Check the declared media type. The decoded format is
    # checked separately because client-supplied types can be wrong.
    if file.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=415,
            detail="Unsupported media type. Upload a JPEG or PNG image.",
        )

    # Read at most one byte beyond the limit to detect oversized files.
    content = await file.read(MAX_FILE_SIZE + 1)

    if not content:
        raise HTTPException(
            status_code=400,
            detail="The uploaded file is empty.",
        )

    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="Image exceeds the 5 MB upload limit.",
        )

    try:
        with Image.open(BytesIO(content)) as image:
            actual_format = image.format
            width, height = image.size

            if actual_format not in ALLOWED_FORMATS:
                raise HTTPException(
                    status_code=415,
                    detail="File content must be JPEG or PNG.",
                )

            expected_content_type = {
                "JPEG": "image/jpeg",
                "PNG": "image/png",
            }[actual_format]

            if file.content_type != expected_content_type:
                raise HTTPException(
                    status_code=415,
                    detail="Declared content type does not match the actual image format.",
              )


            if width < 1 or height < 1:
                raise HTTPException(
                    status_code=400,
                    detail="Invalid image dimensions.",
                )

            if width * height > MAX_IMAGE_PIXELS:
                raise HTTPException(
                    status_code=413,
                    detail="Image dimensions exceed the allowed limit.",
                )

            image.verify()

        # verify() checks integrity; reopen to confirm image metadata.
        with Image.open(BytesIO(content)) as image:
            image.load()

    except HTTPException:
        raise
    except (
        UnidentifiedImageError,
        OSError,
        SyntaxError,
        Image.DecompressionBombError,
        Image.DecompressionBombWarning,
    ):
        raise HTTPException(
            status_code=400,
            detail="The uploaded file is not a valid readable image.",
        ) from None


    image_id = str(uuid4())
    extension = ALLOWED_FORMATS[actual_format]
    storage_name = f"{image_id}{extension}"
    destination = UPLOAD_DIR / storage_name
    case_id = str(uuid4())

    # Save the validated image before creating the database record.
    try:
        with destination.open("xb") as image_file:
            image_file.write(content)
    except OSError:
        raise HTTPException(
            status_code=500,
            detail="Unable to store the uploaded image.",
        ) from None

    try:
        case_record = create_case(
            case_id=case_id,
            image_id=image_id,
            storage_name=storage_name,
            image_format=actual_format,
            width=width,
            height=height,
            size_bytes=len(content),
            user_id=current_user["user_id"],
        )
    except Exception:
        # Remove the image if its database record cannot be created.
        try:
            destination.unlink(missing_ok=True)
        except OSError:
            pass

        raise HTTPException(
            status_code=500,
            detail="Unable to create the case record.",
        ) from None

    audit_event(current_user, "IMAGE_UPLOADED", case_id=case_id)

    return {
        "case_id": case_record["case_id"],
        "image_id": image_id,
        "status": "UPLOADED",
        "filename": storage_name,
        "format": actual_format,
        "width": width,
        "height": height,
        "size_bytes": len(content),
        "created_at": case_record["created_at"],
        "message": (
            "Image validated and stored. "
            "No disease prediction was performed."
        ),
    }

@app.get("/api/v1/cases/{case_id}", tags=["Cases"])
def retrieve_case(case_id: str,current_user: dict = Depends(get_current_user),):
    case_record = get_case(case_id)


    if case_record is None:
        raise HTTPException(status_code=404, detail="Case not found.")

    if (
        case_record["user_id"] != current_user["user_id"]
        and current_user["role"] not in {"admin", "clinician"}
    ):
        raise HTTPException(status_code=404, detail="Case not found.")

    if case_record is None:
        raise HTTPException(
            status_code=404,
            detail="Case not found.",
        )

    return {
        "case_id": case_record["case_id"],
        "image_id": case_record["image_id"],
        "status": case_record["status"],
        "format": case_record["image_format"],
        "width": case_record["width"],
        "height": case_record["height"],
        "size_bytes": case_record["size_bytes"],
        "created_at": case_record["created_at"],
    }


@app.get("/api/v1/cases", tags=["Cases"])
def list_cases(current_user: dict = Depends(get_current_user)):
    records = (
        get_all_cases()
        if current_user["role"] in {"admin", "clinician"}
        else get_cases_for_user(current_user["user_id"])
    )
    return [
        {
            "case_id": case["case_id"],
            "status": case["status"],
            "format": case["image_format"],
            "width": case["width"],
            "height": case["height"],
            "size_bytes": case["size_bytes"],
            "created_at": case["created_at"],
        }
        for case in records
    ]


@app.get("/api/v1/cases/{case_id}/image", tags=["Cases"])
def retrieve_case_image(case_id: str,current_user: dict = Depends(get_current_user),):
    case_record = get_case(case_id)

    if case_record is None:
        raise HTTPException(status_code=404, detail="Case not found.")

    if (
        case_record["user_id"] != current_user["user_id"]
        and current_user["role"] not in {"admin", "clinician"}
    ):
        raise HTTPException(status_code=404, detail="Case not found.")


    if case_record is None:
        raise HTTPException(
            status_code=404,
            detail="Case not found.",
        )

    image_path = (
        UPLOAD_DIR / case_record["storage_name"]
    ).resolve()

    if image_path.parent != UPLOAD_DIR.resolve():
        raise HTTPException(
            status_code=500,
            detail="Invalid image storage reference.",
        )

    if not image_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="Stored image not found.",
        )

    media_types = {
        "JPEG": "image/jpeg",
        "PNG": "image/png",
    }

    return FileResponse(
        path=image_path,
        media_type=media_types[case_record["image_format"]],
    )


def _owned_case_path(case_id: str, current_user: dict) -> Path:
    case_record = get_case(case_id)
    if (
        case_record is None
        or (
            case_record["user_id"] != current_user["user_id"]
            and current_user["role"] not in {"admin", "clinician"}
        )
    ):
        raise HTTPException(status_code=404, detail="Case not found.")
    image_path = (UPLOAD_DIR / case_record["storage_name"]).resolve()
    if image_path.parent != UPLOAD_DIR.resolve() or not image_path.is_file():
        raise HTTPException(status_code=404, detail="Stored image not found.")
    return image_path


@app.get("/api/v1/cases/{case_id}/quality", tags=["Analysis"])
def case_quality(case_id: str, current_user: dict = Depends(get_current_user)):
    image_path = _owned_case_path(case_id, current_user)
    return assess_image_quality(image_path)


@app.get("/api/v1/cases/{case_id}/lesion", tags=["Analysis"])
def case_lesion(case_id: str, current_user: dict = Depends(get_current_user)):
    image_path = _owned_case_path(case_id, current_user)
    return detect_lesion(image_path)

@app.get("/api/v1/cases/{case_id}/gradcam", tags=["Analysis"])
def case_gradcam(
    case_id: str,
    current_user: dict = Depends(get_current_user),
):
    image_path = _owned_case_path(case_id, current_user)

    try:
        result = generate_gradcam(image_path)

    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=503,
            detail="The prediction model is not available.",
        ) from exc

    except (OSError, RuntimeError, ValueError) as exc:
        raise HTTPException(
            status_code=500,
            detail="Unable to generate the Grad-CAM explanation.",
        ) from exc

    image_buffer = BytesIO()
    result["image"].save(image_buffer, format="PNG")
    image_buffer.seek(0)

    return StreamingResponse(
        image_buffer,
        media_type="image/png",
        headers={"Cache-Control": "no-store"},
    )
@app.post("/api/v1/cases/{case_id}/predict", tags=["Analysis"])
def predict_case(case_id: str, current_user: dict = Depends(get_current_user)):
    image_path = _owned_case_path(case_id, current_user)
    try:
        result = predict_image(image_path)
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=503,
            detail="The prediction model is not available.",
        ) from exc
    except (OSError, RuntimeError, ValueError) as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Prediction failed: {exc}",
        ) from exc

    prediction = create_prediction(
        prediction_id=str(uuid4()),
        case_id=case_id,
        model_name=result["model_name"],
        predicted_class=result["predicted_class"],
        confidence=result["confidence"],
        probabilities=result.get("probabilities"),
    )
    audit_event(current_user, "IMAGE_ANALYZED", case_id=case_id)
    return prediction


@app.get("/api/v1/cases/{case_id}/prediction", tags=["Analysis"])
def case_prediction(
    case_id: str,
    current_user: dict = Depends(get_current_user),
):
    _owned_case_path(case_id, current_user)
    prediction = get_prediction_for_case(case_id)
    if prediction is None:
        raise HTTPException(status_code=404, detail="Prediction not available.")
    return prediction


@app.get("/api/v1/cases/{case_id}/report/pdf", tags=["Reports"])
def case_report_pdf(
    case_id: str,
    current_user: dict = Depends(get_current_user),
):
    image_path = _owned_case_path(case_id, current_user)
    case_record = get_case(case_id)
    if case_record is None:
        raise HTTPException(status_code=404, detail="Case not found.")

    prediction = get_prediction_for_case(case_id)
    quality = None
    lesion = None
    gradcam_image = None

    try:
        quality = assess_image_quality(image_path)
    except (OSError, ValueError):
        quality = None

    try:
        lesion = detect_lesion(image_path)
    except (OSError, ValueError, RuntimeError):
        lesion = None

    try:
        gradcam_result = generate_gradcam(image_path)
        gradcam_image = gradcam_result.get("image")
    except (FileNotFoundError, OSError, RuntimeError, ValueError):
        gradcam_image = None

    if current_user["role"] in {"admin", "clinician"}:
        patient_identifier = case_record.get("user_id") or "Not associated"
    else:
        patient_identifier = "Authenticated patient account"

    try:
        pdf = generate_pdf_report(
            case=case_record,
            prediction=prediction,
            quality=quality,
            lesion=lesion,
            image_path=image_path,
            patient_identifier=patient_identifier,
            gradcam=gradcam_image,
        )
    except (OSError, ValueError, RuntimeError) as exc:
        raise HTTPException(
            status_code=500,
            detail="Unable to generate the PDF report.",
        ) from exc

    audit_event(current_user, "REPORT_GENERATED", case_id=case_id)
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={
            "Content-Disposition": (
                f'attachment; filename="DermAI_Report_{case_id}.pdf"'
            )
        },
    )


@app.get("/api/v1/predictions", tags=["Analysis"])
def list_predictions(current_user: dict = Depends(get_current_user)):
    return (
        get_all_predictions()
        if current_user["role"] in {"admin", "clinician"}
        else get_predictions_for_user(current_user["user_id"])
    )


@app.post("/api/v1/auth/register", status_code=201, tags=["Authentication"])
def register(registration: Registration):
    email = registration.email.strip().lower()

    if (
        len(email) > 254
        or email.count("@") != 1
        or not email.split("@")[0]
        or "." not in email.split("@")[1]
    ):
        raise HTTPException(status_code=400, detail="Invalid email address.")

    if (
        len(registration.password) < 8
        or not any(character.islower() for character in registration.password)
        or not any(character.isupper() for character in registration.password)
        or not any(character.isdigit() for character in registration.password)
    ):
        raise HTTPException(
            status_code=400,
            detail=(
                "Password must contain at least 8 characters, including an "
                "uppercase letter, a lowercase letter, and a number."
            ),
        )

    display_name = registration.display_name.strip()
    if len(display_name) > 120:
        raise HTTPException(
            status_code=400,
            detail="Full name must be 120 characters or fewer.",
        )

    if get_user_by_email(email):
        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists.",
        )

    user_id = str(uuid4())
    hashed_password = password_hash.hash(registration.password)
    approval_status = (
        "pending" if registration.role == "clinician" else "approved"
    )

    try:
        create_user(
            user_id,
            email,
            hashed_password,
            registration.role,
            display_name or None,
            approval_status,
        )
    except Exception as exc:
        # SQLite uniqueness also protects against simultaneous registrations.
        import sqlite3

        if isinstance(exc, sqlite3.IntegrityError):
            raise HTTPException(
                status_code=409,
                detail="An account with this email already exists.",
            ) from None
        raise

    audit_event(
        {"user_id": user_id, "role": registration.role},
        "USER_REGISTERED",
        details=(
            "Clinician approval pending."
            if approval_status == "pending"
            else None
        ),
    )

    return {
        "user_id": user_id,
        "email": email,
        "display_name": display_name,
        "role": registration.role,
        "approval_status": approval_status,
        "message": (
            "Registration received. Clinician access is pending administrator approval."
            if approval_status == "pending"
            else "Account created successfully."
        ),
    }


@app.post("/api/v1/auth/login", tags=["Authentication"])
def login(credentials: Credentials):
    user = get_user_by_email(credentials.email)

    if (
        user is None
        or not password_hash.verify(
            credentials.password,
            user["password_hash"],
        )
    ):
        raise HTTPException(
            status_code=401,
            detail="Incorrect email or password.",
        )

    if (
        user["role"] == "clinician"
        and user.get("approval_status") != "approved"
    ):
        raise HTTPException(
            status_code=403,
            detail="Clinician account pending administrator approval.",
        )

    audit_event(user, "LOGIN")
    return {
        "access_token": create_access_token(user["user_id"]),
        "token_type": "bearer",
        "expires_in": ACCESS_TOKEN_MINUTES * 60,
        "user": {
            "user_id": user["user_id"],
            "email": user["email"],
            "role": user["role"],
            "display_name": user.get("display_name") or "",
            "approval_status": user.get("approval_status", "approved"),
        },
    }


@app.post("/api/v1/cases/{case_id}/review", tags=["Cases"])
def review_case_endpoint(
    case_id: str,
    current_user: dict = Depends(require_roles("clinician")),
):
    case_record = get_case(case_id)
    if case_record is None:
        raise HTTPException(status_code=404, detail="Case not found.")
    if case_record["status"] == "REVIEWED":
        raise HTTPException(status_code=409, detail="Case has already been reviewed.")
    reviewed_at = datetime.now(timezone.utc).isoformat()
    updated = review_case(case_id, current_user["user_id"], reviewed_at)
    if updated is None:
        raise HTTPException(status_code=409, detail="Case has already been reviewed.")
    audit_event(current_user, "CASE_REVIEWED", case_id=case_id)
    return {
        "case_id": updated["case_id"],
        "status": updated["status"],
        "reviewed_by": updated["reviewed_by"],
        "reviewed_at": updated["reviewed_at"],
    }


@app.get("/api/v1/reports", tags=["Reports"])
def list_reports(current_user: dict = Depends(require_roles("admin", "clinician"))):
    return get_all_reports()


@app.get("/api/v1/admin/overview", tags=["Admin"])
def admin_overview(
    current_user: dict = Depends(require_roles("admin")),
):
    with get_connection() as connection:
        user_count = connection.execute(
            "SELECT COUNT(*) FROM users"
        ).fetchone()[0]
        clinician_count = connection.execute(
            "SELECT COUNT(*) FROM users WHERE role = 'clinician'"
        ).fetchone()[0]
        patient_count = connection.execute(
            "SELECT COUNT(*) FROM users WHERE role = 'patient'"
        ).fetchone()[0]
        case_count = connection.execute(
            "SELECT COUNT(*) FROM cases"
        ).fetchone()[0]
        pending_count = connection.execute(
            "SELECT COUNT(*) FROM cases WHERE status = 'UPLOADED'"
        ).fetchone()[0]
        completed_count = connection.execute(
            "SELECT COUNT(*) FROM predictions"
        ).fetchone()[0]
        registrations = connection.execute(
            """
            SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count
            FROM users
            GROUP BY day
            ORDER BY day DESC
            LIMIT 30
            """
        ).fetchall()
        recent_users = connection.execute(
            """
            SELECT user_id, email, role, created_at
            FROM users
            ORDER BY created_at DESC
            LIMIT 10
            """
        ).fetchall()
        recent_cases = connection.execute(
            """
            SELECT case_id, status, created_at, user_id
            FROM cases
            ORDER BY created_at DESC
            LIMIT 10
            """
        ).fetchall()
        analysis_activity = connection.execute(
            """
            SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count
            FROM cases
            GROUP BY day
            ORDER BY day DESC
            LIMIT 30
            """
        ).fetchall()
        case_status_distribution = connection.execute(
            """
            SELECT status, COUNT(*) AS count
            FROM cases
            GROUP BY status
            ORDER BY status
            """
        ).fetchall()
        disease_distribution = connection.execute(
            """
            SELECT predicted_class, COUNT(*) AS count
            FROM predictions
            GROUP BY predicted_class
            ORDER BY count DESC
            """
        ).fetchall()
        clinician_activity = connection.execute(
            """
            SELECT u.user_id, u.email, COUNT(c.case_id) AS case_count
            FROM users u
            LEFT JOIN cases c ON c.user_id = u.user_id
            WHERE u.role = 'clinician'
            GROUP BY u.user_id, u.email
            ORDER BY case_count DESC
            """
        ).fetchall()
        patient_activity = connection.execute(
            """
            SELECT u.user_id, u.email, COUNT(c.case_id) AS case_count
            FROM users u
            LEFT JOIN cases c ON c.user_id = u.user_id
            WHERE u.role = 'patient'
            GROUP BY u.user_id, u.email
            ORDER BY case_count DESC
            LIMIT 20
            """
        ).fetchall()

    return {
        "total_users": user_count,
        "total_clinicians": clinician_count,
        "total_patients": patient_count,
        "total_analyses": case_count,
        "pending_cases": pending_count,
        "completed_analyses": completed_count,
        "user_registration_activity": [
            dict(row) for row in reversed(registrations)
        ],
        "analysis_activity": [
            dict(row) for row in reversed(analysis_activity)
        ],
        "case_status_distribution": [dict(row) for row in case_status_distribution],
        "disease_distribution": [dict(row) for row in disease_distribution],
        "clinician_activity": [dict(row) for row in clinician_activity],
        "patient_activity": [dict(row) for row in patient_activity],
        "recent_users": [dict(row) for row in recent_users],
        "recent_activity": [dict(row) for row in recent_cases],
    }


@app.get("/api/v1/admin/users", tags=["Admin"])
def admin_users(
    current_user: dict = Depends(require_roles("admin")),
):
    with get_connection() as connection:
        rows = connection.execute(
            """
            SELECT user_id, email, role, approval_status, created_at
            FROM users
            ORDER BY created_at DESC
            """
        ).fetchall()
    return [dict(row) for row in rows]


@app.get("/api/v1/admin/clinicians", tags=["Admin"])
def admin_clinicians(
    current_user: dict = Depends(require_roles("admin")),
):
    with get_connection() as connection:
        rows = connection.execute(
            """
            SELECT user_id, email, display_name, approval_status, created_at
            FROM users
            WHERE role = 'clinician'
            ORDER BY
                CASE approval_status WHEN 'pending' THEN 0 ELSE 1 END,
                created_at DESC
            """
        ).fetchall()
    return [dict(row) for row in rows]


@app.post(
    "/api/v1/admin/clinicians/{user_id}/approve",
    tags=["Admin"],
)
def approve_clinician_endpoint(
    user_id: str,
    current_user: dict = Depends(require_roles("admin")),
):
    clinician = approve_clinician(user_id)
    if clinician is None:
        raise HTTPException(
            status_code=404,
            detail="Pending clinician account not found.",
        )
    audit_event(
        current_user,
        "CLINICIAN_APPROVED",
        details=f"Approved clinician account {user_id}.",
    )
    return {
        "user_id": clinician["user_id"],
        "email": clinician["email"],
        "role": clinician["role"],
        "approval_status": clinician["approval_status"],
    }


@app.get("/api/v1/admin/audit-logs", tags=["Admin"])
def admin_audit_logs(
    search: str | None = None,
    role: str | None = None,
    action: str | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
    current_user: dict = Depends(require_roles("admin")),
):
    return get_audit_logs(
        search=search,
        role=role,
        action=action,
        date_from=date_from,
        date_to=date_to,
    )


@app.get("/api/v1/admin/model-performance", tags=["Admin"])
def model_performance(
    current_user: dict = Depends(require_roles("admin")),
):
    model_dir = PROJECT_ROOT / "reports" / "model"
    report_specs = [
        {
            "model": "MobileNetV3-Large",
            "architecture": "MobileNetV3",
            "variant": "Large",
            "report": "mobilenetv3_large_test_metrics.json",
            "confusion_matrix": "mobilenetv3_large_test_confusion_matrix.csv",
        },
        {
            "model": "EfficientNet-B0",
            "architecture": "EfficientNet-B0",
            "variant": None,
            "report": "efficientnet_b0_test_metrics.json",
            "confusion_matrix": "efficientnet_b0_test_confusion_matrix.csv",
        },
    ]
    results = []
    for spec in report_specs:
        report_path = model_dir / spec["report"]
        matrix_path = model_dir / spec["confusion_matrix"]
        if not report_path.is_file():
            raise HTTPException(
                status_code=404,
                detail=f"Model evaluation report is missing: {report_path.name}",
            )

        with report_path.open(encoding="utf-8") as file:
            metrics = json.load(file)
        result = {
            **metrics,
            "model": spec["model"],
            "architecture": spec["architecture"],
            "variant": spec["variant"],
            "selected": (
                metrics.get("architecture") == PREDICTION_ARCHITECTURE
            ),
            "confusion_matrix": [],
        }
        if matrix_path.is_file():
            with matrix_path.open(encoding="utf-8", newline="") as file:
                result["confusion_matrix"] = list(csv.reader(file))
        results.append(result)
    return results
