"""DermAI upload, case, and experimental classifier API."""

from __future__ import annotations

from contextlib import asynccontextmanager, contextmanager
from datetime import datetime, timezone
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import os
import sqlite3
from uuid import uuid4

from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.responses import JSONResponse
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from app import security
from app.image_quality import assess_image
from app.image_preprocessing import (
    IMAGE_SIZE,
    MAX_FILE_SIZE,
    ImageValidationError,
    preprocess_image_bytes,
)
from app.ml.serving import ClassifierService, SegmentationService


PROJECT_DIR = Path(__file__).resolve().parents[2]
STORAGE_DIR = Path(os.getenv("DERMAI_STORAGE_DIR", PROJECT_DIR / "backend" / "storage"))
UPLOAD_DIR = STORAGE_DIR / "uploads"
DATABASE_PATH = Path(os.getenv("DERMAI_DATABASE_PATH", STORAGE_DIR / "dermai.sqlite3"))
SCHEMA_PATH = Path(__file__).resolve().parents[1] / "schema.sql"
PREPROCESSING_VERSION = "mobilenetv2-rgb-224-bilinear-v1"
API_CONTRACT = "dermai-auth-cases-v1"
IS_PRODUCTION = os.getenv("DERMAI_ENV", "development").strip().lower() == "production"
_local_origins = [
    "http://127.0.0.1:5173",
    "http://localhost:5173",
    "http://127.0.0.1:5500",
    "http://localhost:5500",
    "http://127.0.0.1:5501",
    "http://localhost:5501",
]
_configured_origins = os.getenv("DERMAI_CORS_ORIGINS")
if IS_PRODUCTION and not _configured_origins:
    raise RuntimeError("Set DERMAI_CORS_ORIGINS to the exact HTTPS frontend origin in production.")
CORS_ORIGINS = (
    [origin.strip().rstrip("/") for origin in _configured_origins.split(",") if origin.strip()]
    if _configured_origins
    else _local_origins
)
if IS_PRODUCTION and not CORS_ORIGINS:
    raise RuntimeError("DERMAI_CORS_ORIGINS must include at least one exact HTTPS frontend origin.")
bearer_scheme = HTTPBearer(auto_error=False)
classifier_service = ClassifierService()
segmentation_service = SegmentationService()


class Credentials(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=10, max_length=256)


def connect_database() -> sqlite3.Connection:
    connection = sqlite3.connect(DATABASE_PATH, timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


@contextmanager
def database_session():
    connection = connect_database()
    try:
        with connection:
            yield connection
    finally:
        connection.close()


def initialize_storage() -> None:
    STORAGE_DIR.mkdir(parents=True, exist_ok=True)
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    with database_session() as connection:
        connection.executescript(SCHEMA_PATH.read_text(encoding="utf-8"))
        columns = {row["name"] for row in connection.execute("PRAGMA table_info(users)")}
        if "password_hash" not in columns:
            connection.execute("ALTER TABLE users ADD COLUMN password_hash TEXT")
        prediction_score_columns = {row["name"] for row in connection.execute("PRAGMA table_info(prediction_scores)")}
        if "raw_score" not in prediction_score_columns:
            connection.execute("ALTER TABLE prediction_scores ADD COLUMN raw_score REAL")
        prediction_columns = {row["name"] for row in connection.execute("PRAGMA table_info(predictions)")}
        if "confidence_calibrated" not in prediction_columns:
            connection.execute("ALTER TABLE predictions ADD COLUMN confidence_calibrated INTEGER NOT NULL DEFAULT 0")
        for role_name, description in (
            ("patient", "Account owner; may access their own cases."),
            ("clinician", "Authorized clinical reviewer; role assignment is restricted."),
            ("admin", "System administrator; role assignment is restricted."),
        ):
            connection.execute(
                "INSERT OR IGNORE INTO roles (role_id, role_name, description) VALUES (?, ?, ?)",
                (role_name, role_name, description),
            )
    security.configure_secret(STORAGE_DIR)


@asynccontextmanager
async def lifespan(_: FastAPI):
    initialize_storage()
    yield


app = FastAPI(
    title="DermAI API",
    description=(
        "Authenticated image upload, case storage, quality analysis, and "
        "experimental PAD-UFES-20 classifier inference for the DermAI research prototype."
    ),
    version="0.6.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=None if IS_PRODUCTION else r"https?://(?:127\.0\.0\.1|localhost):517[3-9]",
    allow_origins=CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


@app.middleware("http")
async def upload_body_limit(request, call_next):
    if request.url.path == "/cases/upload":
        length = request.headers.get("content-length")
        if length:
            try:
                if int(length) > MAX_FILE_SIZE + 64 * 1024:
                    return JSONResponse(status_code=413, content={"detail": "Maximum image size is 10 MB."})
            except ValueError:
                return JSONResponse(status_code=400, content={"detail": "Invalid Content-Length header."})
    return await call_next(request)


@app.get("/")
def home() -> dict:
    return {"service": "DermAI API", "version": app.version, "docs": "/docs"}


@app.get("/health")
def health() -> dict:
    return {
        "status": "healthy",
        "service": "DermAI API",
        "version": app.version,
        "api_contract": API_CONTRACT,
        "model_loaded": classifier_service.available,
        "classifier_loaded": classifier_service.available,
        "classifier_architecture": classifier_service.display_name if classifier_service.available else None,
        "confidence_calibrated": classifier_service.calibration_available,
        "gradcam_loaded": classifier_service.explainability_available,
        "segmentation_loaded": segmentation_service.available,
        "classifier_model_version": classifier_service.model_version,
        "segmentation_model_version": segmentation_service.model_version,
        "message": "Upload and image-quality analysis are available; classifier availability is reported separately.",
    }


@app.get("/health/database")
def database_health() -> dict:
    try:
        with database_session() as connection:
            connection.execute("SELECT 1").fetchone()
        return {"status": "connected", "database": "SQLite"}
    except sqlite3.Error as exc:
        raise HTTPException(status_code=503, detail="Local case storage is unavailable.") from exc


@app.post("/auth/register", status_code=201)
def register(payload: Credentials) -> dict:
    email = payload.email.strip().lower()
    if not security.valid_email(email):
        raise HTTPException(status_code=422, detail="Enter a valid email address.")
    user_id = uuid4().hex
    created_at = datetime.now(timezone.utc).isoformat()
    password_hash = security.hash_password(payload.password)
    try:
        with database_session() as connection:
            connection.execute(
                "INSERT INTO users (user_id, email, password_hash, created_at) VALUES (?, ?, ?, ?)",
                (user_id, email, password_hash, created_at),
            )
            connection.execute(
                "INSERT INTO user_roles (user_id, role_id, granted_at) VALUES (?, 'patient', ?)",
                (user_id, created_at),
            )
    except sqlite3.IntegrityError as exc:
        raise HTTPException(status_code=409, detail="An account with this email already exists.") from exc
    return _auth_response(user_id, email, ["patient"])


@app.post("/auth/login")
def login(payload: Credentials) -> dict:
    email = payload.email.strip().lower()
    try:
        with database_session() as connection:
            row = connection.execute(
                "SELECT user_id, email, password_hash, disabled_at FROM users WHERE email = ?", (email,)
            ).fetchone()
            if row is None or row["disabled_at"] or not row["password_hash"] or not security.verify_password(payload.password, row["password_hash"]):
                raise HTTPException(status_code=401, detail="Email or password is incorrect.", headers={"WWW-Authenticate": "Bearer"})
            roles = _user_roles(connection, row["user_id"])
            return _auth_response(row["user_id"], row["email"], roles)
    except sqlite3.Error as exc:
        raise HTTPException(status_code=503, detail="Account service is unavailable.") from exc


def _auth_response(user_id: str, email: str, roles: list[str]) -> dict:
    return {"access_token": security.issue_token(user_id), "token_type": "bearer", "expires_in": security.TOKEN_TTL_SECONDS,
            "user": {"user_id": user_id, "email": email, "roles": roles}}


def _user_roles(connection: sqlite3.Connection, user_id: str) -> list[str]:
    rows = connection.execute(
        "SELECT r.role_name FROM roles r JOIN user_roles ur ON ur.role_id=r.role_id WHERE ur.user_id=? ORDER BY r.role_name",
        (user_id,),
    ).fetchall()
    return [row["role_name"] for row in rows]


def get_current_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme)) -> dict:
    user_id = security.read_token(credentials.credentials) if credentials else None
    if not user_id:
        raise HTTPException(status_code=401, detail="Sign in to access this resource.", headers={"WWW-Authenticate": "Bearer"})
    try:
        with database_session() as connection:
            user = connection.execute(
                "SELECT user_id, email FROM users WHERE user_id=? AND disabled_at IS NULL", (user_id,)
            ).fetchone()
            if user is None:
                raise HTTPException(status_code=401, detail="The account is unavailable.", headers={"WWW-Authenticate": "Bearer"})
            return {**dict(user), "roles": _user_roles(connection, user_id)}
    except sqlite3.Error as exc:
        raise HTTPException(status_code=503, detail="Account service is unavailable.") from exc


@app.get("/auth/me")
def auth_me(user: dict = Depends(get_current_user)) -> dict:
    return {"user": user}


@app.post("/admin/users/{user_id}/roles/{role_name}", status_code=204)
def assign_role(user_id: str, role_name: str, user: dict = Depends(get_current_user)) -> None:
    if "admin" not in user["roles"]:
        raise HTTPException(status_code=403, detail="Administrator access is required.")
    if role_name not in {"patient", "clinician", "admin"}:
        raise HTTPException(status_code=422, detail="Role name is not recognized.")
    granted_at = datetime.now(timezone.utc).isoformat()
    try:
        with database_session() as connection:
            if connection.execute("SELECT 1 FROM users WHERE user_id=?", (user_id,)).fetchone() is None:
                raise HTTPException(status_code=404, detail="User not found.")
            connection.execute("INSERT OR IGNORE INTO user_roles (user_id, role_id, granted_at) VALUES (?, ?, ?)",
                               (user_id, role_name, granted_at))
    except sqlite3.Error as exc:
        raise HTTPException(status_code=503, detail="Role assignment could not be saved.") from exc


@app.post("/cases/upload", status_code=201)
async def upload_image(image: UploadFile = File(...), user: dict = Depends(get_current_user)) -> dict:
    """Validate and store an image. The multipart field name is `image`."""
    try:
        content = await image.read(MAX_FILE_SIZE + 1)
        processed = preprocess_image_bytes(content)
        quality = assess_image(content)
    except ImageValidationError as exc:
        message = str(exc)
        if "10 MB" in message or "dimensions are too large" in message:
            status_code = 413
        elif "JPEG, PNG, or WebP" in message:
            status_code = 415
        else:
            status_code = 400
        raise HTTPException(status_code=status_code, detail=str(exc)) from exc
    finally:
        await image.close()

    case_id = uuid4().hex
    image_id = uuid4().hex
    filename = f"{image_id}.jpg"
    destination = UPLOAD_DIR / filename
    storage_key = f"uploads/{filename}"
    created_at = datetime.now(timezone.utc).isoformat()
    content_hash = sha256(content).hexdigest()

    try:
        destination.write_bytes(processed.image_bytes)
        with database_session() as connection:
            connection.execute(
                "INSERT INTO cases (case_id, user_id, status, created_at, updated_at) "
                "VALUES (?, ?, 'validated', ?, ?)",
                (case_id, user["user_id"], created_at, created_at),
            )
            connection.execute(
                """INSERT INTO image_assets
                   (image_id, case_id, storage_key, sha256, source_format,
                    source_width, source_height, processed_width, processed_height,
                    byte_size, preprocessing_version, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    image_id,
                    case_id,
                    storage_key,
                    content_hash,
                    processed.source_format,
                    processed.source_width,
                    processed.source_height,
                    processed.width,
                    processed.height,
                    len(content),
                    PREPROCESSING_VERSION,
                    created_at,
                ),
            )
            connection.execute(
                """INSERT INTO quality_checks (quality_id, case_id, source_width, source_height,
                   exif_orientation, brightness_mean, contrast_stddev, sharpness_laplacian_variance,
                   flags_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (uuid4().hex, case_id, quality["width"], quality["height"], quality["exif_orientation"],
                 quality["brightness_mean"], quality["contrast_stddev"], quality["sharpness_laplacian_variance"],
                 json.dumps(quality["flags"]), created_at),
            )
    except (OSError, sqlite3.Error) as exc:
        destination.unlink(missing_ok=True)
        raise HTTPException(
            status_code=503,
            detail="The validated image could not be saved. Please try again.",
        ) from exc

    return {
        "case_id": case_id,
        "status": "validated",
        "image_id": image_id,
        "created_at": created_at,
        "width": processed.source_width,
        "height": processed.source_height,
        "format": processed.source_format,
        "processed_width": IMAGE_SIZE[0],
        "processed_height": IMAGE_SIZE[1],
        "preprocessing_version": PREPROCESSING_VERSION,
        "quality": quality,
        "analysis_status": "validated",
        "message": "Image validated, quality measurements recorded, and case stored. Run analysis to evaluate configured models.",
    }


def _case_access(connection: sqlite3.Connection, case_id: str, user: dict) -> sqlite3.Row:
    row = connection.execute("SELECT * FROM cases WHERE case_id=?", (case_id,)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Case not found.")
    if row["user_id"] != user["user_id"] and not ({"clinician", "admin"} & set(user["roles"])):
        raise HTTPException(status_code=403, detail="You are not authorized to access this case.")
    return row


def _case_details(connection: sqlite3.Connection, case_id: str) -> dict:
    row = connection.execute(
        """SELECT c.case_id, c.status, c.created_at, c.updated_at, c.failure_code,
                  i.image_id, i.source_format, i.source_width, i.source_height,
                  i.processed_width, i.processed_height, i.preprocessing_version
           FROM cases c JOIN image_assets i ON i.case_id=c.case_id WHERE c.case_id=?""",
        (case_id,),
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Case not found.")
    quality = connection.execute(
        "SELECT * FROM quality_checks WHERE case_id=? ORDER BY created_at DESC LIMIT 1", (case_id,)
    ).fetchone()
    predictions = connection.execute(
        "SELECT * FROM predictions WHERE case_id=? ORDER BY created_at DESC", (case_id,)
    ).fetchall()
    localizations = connection.execute(
        "SELECT * FROM localization_results WHERE case_id=? ORDER BY created_at DESC", (case_id,)
    ).fetchall()
    prediction_items = []
    for item in predictions:
        prediction = dict(item)
        score_rows = connection.execute("SELECT class_code, score, raw_score FROM prediction_scores WHERE prediction_id=? ORDER BY score DESC",
                                        (item["prediction_id"],)).fetchall()
        prediction["scores"] = {score["class_code"]: score["score"] for score in score_rows}
        prediction["raw_scores"] = {score["class_code"]: (score["raw_score"] if score["raw_score"] is not None else score["score"]) for score in score_rows}
        explanation = connection.execute("SELECT explanation_id FROM prediction_explanations WHERE prediction_id=?", (item["prediction_id"],)).fetchone()
        prediction["explanation_id"] = explanation["explanation_id"] if explanation else None
        prediction_items.append(prediction)
    return {"case": dict(row), "quality": _format_quality(dict(quality)) if quality else None,
            "predictions": prediction_items, "localizations": [dict(item) for item in localizations],
            "experimental_only": True}


def _format_quality(quality: dict) -> dict:
    quality["flags"] = json.loads(quality.pop("flags_json"))
    quality["interpretation"] = "Descriptive capture heuristics only; not a diagnostic or validated image-quality score."
    return quality


@app.get("/cases")
def list_cases(user: dict = Depends(get_current_user)) -> dict:
    try:
        with database_session() as connection:
            if {"clinician", "admin"} & set(user["roles"]):
                rows = connection.execute("SELECT case_id FROM cases ORDER BY created_at DESC LIMIT 200").fetchall()
            else:
                rows = connection.execute("SELECT case_id FROM cases WHERE user_id=? ORDER BY created_at DESC LIMIT 200", (user["user_id"],)).fetchall()
            return {"cases": [_case_details(connection, row["case_id"]) for row in rows]}
    except sqlite3.Error as exc:
        raise HTTPException(status_code=503, detail="Case storage is unavailable.") from exc


@app.get("/cases/{case_id}")
def get_case(case_id: str, user: dict = Depends(get_current_user)) -> dict:
    """Retrieve a case owned by the signed-in user, or reviewed by an authorized role."""
    try:
        with database_session() as connection:
            _case_access(connection, case_id, user)
            return _case_details(connection, case_id)
    except sqlite3.Error as exc:
        raise HTTPException(status_code=503, detail="Case storage is unavailable.") from exc



@app.get("/cases/{case_id}/image")
def get_case_image(case_id: str, user: dict = Depends(get_current_user)) -> FileResponse:
    try:
        with database_session() as connection:
            _case_access(connection, case_id, user)
            row = connection.execute("SELECT storage_key FROM image_assets WHERE case_id=?", (case_id,)).fetchone()
    except sqlite3.Error as exc:
        raise HTTPException(status_code=503, detail="Case storage is unavailable.") from exc
    path = (STORAGE_DIR / row["storage_key"]).resolve() if row else None
    if path is None or UPLOAD_DIR.resolve() not in path.parents or not path.is_file():
        raise HTTPException(status_code=404, detail="Stored image not found.")
    return FileResponse(path, media_type="image/jpeg", filename=f"{case_id}.jpg")


@app.get("/cases/{case_id}/predictions/{prediction_id}/gradcam.png")
def get_case_gradcam(case_id: str, prediction_id: str, user: dict = Depends(get_current_user)) -> FileResponse:
    try:
        with database_session() as connection:
            _case_access(connection, case_id, user)
            row = connection.execute(
                """SELECT e.storage_key FROM prediction_explanations e JOIN predictions p
                   ON p.prediction_id=e.prediction_id WHERE p.case_id=? AND p.prediction_id=?
                   AND e.explanation_type='gradcam'""", (case_id, prediction_id)
            ).fetchone()
    except sqlite3.Error as exc:
        raise HTTPException(status_code=503, detail="Case storage is unavailable.") from exc
    path = (STORAGE_DIR / row["storage_key"]).resolve() if row else None
    explanations_dir = (STORAGE_DIR / "explanations").resolve()
    if path is None or explanations_dir not in path.parents or not path.is_file():
        raise HTTPException(status_code=404, detail="Stored explanation not found.")
    return FileResponse(path, media_type="image/png", filename=f"{prediction_id}-gradcam.png")


@app.get("/cases/{case_id}/report.pdf")
def get_case_report(case_id: str, user: dict = Depends(get_current_user)) -> StreamingResponse:
    """Download an owner-protected PDF containing the stored case and analysis summary."""
    try:
        with database_session() as connection:
            _case_access(connection, case_id, user)
            details = _case_details(connection, case_id)
    except sqlite3.Error as exc:
        raise HTTPException(status_code=503, detail="Case storage is unavailable.") from exc

    try:
        from reportlab.lib import colors
        from reportlab.lib.pagesizes import letter
        from reportlab.lib.styles import getSampleStyleSheet
        from reportlab.lib.units import inch
        from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
    except ImportError as exc:
        raise HTTPException(status_code=503, detail="PDF reporting dependency is missing. Install backend/requirements.txt.") from exc

    case, quality = details["case"], details["quality"]
    predictions = details["predictions"]
    buffer = BytesIO()
    document = SimpleDocTemplate(buffer, pagesize=letter, rightMargin=0.65*inch, leftMargin=0.65*inch,
                                 topMargin=0.65*inch, bottomMargin=0.65*inch)
    styles = getSampleStyleSheet()
    story = [Paragraph("DermAI — Research Case Report", styles["Title"]),
             Paragraph("Experimental image-analysis record · not a medical diagnosis", styles["Italic"]), Spacer(1, 14)]
    rows = [["Case ID", case_id], ["Created", case["created_at"]], ["Status", case["status"]],
            ["Image", f"{case['source_width']} × {case['source_height']} px · {case['source_format']}"]]
    if quality:
        rows.extend([["Brightness mean", str(quality["brightness_mean"])], ["Contrast spread", str(quality["contrast_stddev"])],
                     ["Sharpness proxy", str(quality["sharpness_laplacian_variance"])],
                     ["Quality flags", ", ".join(quality["flags"]) or "None"]])
    story.append(Table(rows, colWidths=[1.5*inch, 5.2*inch], style=TableStyle([
        ("BACKGROUND", (0,0), (0,-1), colors.HexColor("#edf5f2")),
        ("TEXTCOLOR", (0,0), (-1,-1), colors.HexColor("#2f4f55")),
        ("GRID", (0,0), (-1,-1), 0.35, colors.HexColor("#dce8e3")),
        ("PADDING", (0,0), (-1,-1), 7),
    ])))
    if predictions:
        story.extend([Spacer(1, 15), Paragraph("Experimental model outputs", styles["Heading2"])])
        for prediction in predictions:
            score_label = "temperature-scaled score" if prediction.get("confidence_calibrated") else "raw score"
            story.append(Paragraph(f"Model version: {prediction['model_version']} · class: {prediction['predicted_class']} · {score_label}: {float(prediction['model_score'] or 0):.1%}", styles["BodyText"]))
            score_rows = [["Class", "Calibrated score", "Raw score"]]
            raw_scores = prediction.get("raw_scores", {})
            for label, score in sorted(prediction.get("scores", {}).items(), key=lambda pair: pair[1], reverse=True):
                score_rows.append([label, f"{score:.1%}", f"{raw_scores.get(label, score):.1%}"])
            story.append(Table(score_rows, colWidths=[2.2*inch, 2.2*inch, 2.2*inch], style=TableStyle([
                ("BACKGROUND", (0,0), (-1,0), colors.HexColor("#edf5f2")),
                ("GRID", (0,0), (-1,-1), 0.35, colors.HexColor("#dce8e3")), ("PADDING", (0,0), (-1,-1), 6),
            ])))
    story.extend([Spacer(1, 18), Paragraph("Important limitation", styles["Heading2"]),
                  Paragraph("This academic prototype has weak held-out performance and is not a diagnostic or screening service. Model scores are not probabilities of disease. This report does not replace assessment by a qualified healthcare professional.", styles["BodyText"])])
    document.build(story)
    buffer.seek(0)
    return StreamingResponse(buffer, media_type="application/pdf", headers={
        "Content-Disposition": f'attachment; filename="dermai-case-{case_id[:10]}.pdf"'
    })


@app.post("/cases/{case_id}/analyze")
def analyze_case(case_id: str, user: dict = Depends(get_current_user)) -> dict:
    explanation_path = None
    try:
        with database_session() as connection:
            _case_access(connection, case_id, user)
            image_row = connection.execute("SELECT storage_key FROM image_assets WHERE case_id=?", (case_id,)).fetchone()
            image_path = (STORAGE_DIR / image_row["storage_key"]).resolve()
            if UPLOAD_DIR.resolve() not in image_path.parents or not image_path.is_file():
                raise HTTPException(status_code=404, detail="Stored image not found.")
            case = _case_details(connection, case_id)
            response = {"case_id": case_id, "case_status": case["case"]["status"],
                        "quality": case["quality"], "classification": None, "segmentation": None,
                        "status": "quality_complete", "medical_notice": "Experimental research only. Not a diagnosis; consult a qualified clinician."}
            if classifier_service.available:
                with image_path.open("rb") as source:
                    image_bytes = source.read()
                raw_probabilities = classifier_service.predict(image_bytes)
                probabilities = classifier_service.calibrate(raw_probabilities)
                predicted_code = max(probabilities, key=probabilities.get)
                explanation_png = classifier_service.gradcam(image_bytes, predicted_code)
                created_at = datetime.now(timezone.utc).isoformat()
                prediction_id = uuid4().hex
                if explanation_png:
                    explanations_dir = STORAGE_DIR / "explanations"
                    explanations_dir.mkdir(parents=True, exist_ok=True)
                    explanation_path = explanations_dir / f"{prediction_id}.png"
                    explanation_path.write_bytes(explanation_png)
                connection.execute(
                    """INSERT INTO predictions (prediction_id, case_id, predicted_class, model_score,
                       model_version, preprocessing_version, confidence_calibrated, experimental_only, created_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)""",
                    (prediction_id, case_id, predicted_code, probabilities[predicted_code], classifier_service.model_version,
                     PREPROCESSING_VERSION, int(classifier_service.calibration_available), created_at),
                )
                connection.executemany("INSERT INTO prediction_scores (prediction_id, class_code, score, raw_score) VALUES (?, ?, ?, ?)",
                                        [(prediction_id, label, score, raw_probabilities[label]) for label, score in probabilities.items()])
                if explanation_path:
                    connection.execute(
                        "INSERT INTO prediction_explanations (explanation_id, prediction_id, storage_key, created_at) VALUES (?, ?, ?, ?)",
                        (uuid4().hex, prediction_id, f"explanations/{explanation_path.name}", created_at),
                    )
                ranked_predictions = [
                    {"class_name": label, "score": score}
                    for label, score in sorted(probabilities.items(), key=lambda item: item[1], reverse=True)
                ]
                response["classification"] = {"prediction_id": prediction_id, "predicted_class": predicted_code,
                    "scores": probabilities, "raw_scores": raw_probabilities,
                    "top_3_predictions": ranked_predictions[:3],
                    "top_5_predictions": ranked_predictions[:5],
                    "confidence_calibrated": classifier_service.calibration_available,
                    "calibration_temperature": classifier_service.temperature if classifier_service.calibration_available else None,
                    "gradcam_png_base64": __import__("base64").b64encode(explanation_png).decode("ascii") if explanation_png else None,
                    "model_version": classifier_service.model_version}
                response["status"] = "classification_complete"
            if segmentation_service.available:
                with image_path.open("rb") as source:
                    mask_png, foreground_fraction = segmentation_service.predict(source.read())
                localization_id = uuid4().hex
                mask_name = f"{localization_id}.png"
                masks_dir = STORAGE_DIR / "masks"
                masks_dir.mkdir(parents=True, exist_ok=True)
                mask_path = masks_dir / mask_name
                mask_path.write_bytes(mask_png)
                created_at = datetime.now(timezone.utc).isoformat()
                try:
                    connection.execute(
                        """INSERT INTO localization_results (localization_id, case_id, model_version,
                           mask_storage_key, threshold, lesion_fraction, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)""",
                        (localization_id, case_id, segmentation_service.model_version, f"masks/{mask_name}", 0.5,
                         foreground_fraction, created_at),
                    )
                except sqlite3.Error:
                    mask_path.unlink(missing_ok=True)
                    raise
                response["segmentation"] = {"localization_id": localization_id,
                    "mask_png_base64": __import__("base64").b64encode(mask_png).decode("ascii"),
                    "lesion_fraction": foreground_fraction, "threshold": 0.5,
                    "model_version": segmentation_service.model_version, "experimental_only": True}
                response["status"] = "segmentation_complete"
            elif not classifier_service.available:
                response["status"] = "quality_complete_model_unavailable"
            if classifier_service.available or segmentation_service.available:
                connection.execute("UPDATE cases SET status='completed', updated_at=? WHERE case_id=?",
                                   (datetime.now(timezone.utc).isoformat(), case_id))
                response["case_status"] = "completed"
            return response
    except HTTPException:
        raise
    except (OSError, sqlite3.Error, ValueError) as exc:
        if explanation_path:
            explanation_path.unlink(missing_ok=True)
        raise HTTPException(status_code=503, detail="The case analysis could not be completed.") from exc


@app.post("/cases/{case_id}/predict")
def predict_case(case_id: str, user: dict = Depends(get_current_user)) -> dict:
    """Backward-compatible protected route; executes the configured analysis pipeline."""
    return analyze_case(case_id, user)
