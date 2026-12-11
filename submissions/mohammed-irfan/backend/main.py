
from pathlib import Path
from io import BytesIO
from datetime import datetime, timezone, timedelta
from contextlib import contextmanager
from xml.sax.saxutils import escape
import os
import sqlite3
import json
import uuid
import secrets
import hashlib
import hmac
import re

import numpy as np
import onnxruntime as ort

from PIL import Image, ImageOps, UnidentifiedImageError

from fastapi import (
    FastAPI, UploadFile, File, HTTPException,
    Query, Depends
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, Field

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table,
    TableStyle, Image as PDFImage
)


# ============================================================
# CONFIGURATION
# ============================================================

BASE_DIR = Path(__file__).resolve().parent

MODEL_PATH = BASE_DIR / "models" / "dermai_efficientnetb0_v2.onnx"
DATABASE_PATH = BASE_DIR / "dermai.db"
UPLOAD_DIR = BASE_DIR / "uploads"

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

CLASS_NAMES = ["ACK", "BCC", "MEL", "NEV", "SCC", "SEK"]

CLASS_LABELS = {
    "ACK": "Actinic Keratosis",
    "BCC": "Basal Cell Carcinoma",
    "MEL": "Melanoma",
    "NEV": "Melanocytic Nevus",
    "SCC": "Squamous Cell Carcinoma",
    "SEK": "Seborrheic Keratosis",
}

IMAGE_SIZE = (224, 224)
MAX_FILE_SIZE = 10 * 1024 * 1024
MODEL_VERSION = "EfficientNetB0-ONNX-v2"

SESSION_DAYS = 7
PASSWORD_ITERATIONS = 310000

# Configure this in the environment to bootstrap an administrator.
ADMIN_EMAIL = os.getenv("DERMAI_ADMIN_EMAIL", "").strip().lower()

ALLOWED_CONTENT_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
}

DISCLAIMER = (
    "DermAI is an experimental educational prototype. Its predictions "
    "are not medical diagnoses and must not be used to make treatment "
    "decisions. Consult a qualified dermatologist for medical evaluation."
)


# ============================================================
# APPLICATION
# ============================================================

app = FastAPI(
    title="DermAI API",
    description=(
        "Educational skin image classification prototype with "
        "authentication, patient records, analysis history, "
        "analytics and administrative features."
    ),
    version="5.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:5174",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

bearer_scheme = HTTPBearer(auto_error=False)


# ============================================================
# UTILITIES
# ============================================================

def utc_now():
    return datetime.now(timezone.utc).isoformat()


def safe_json(value, default=None):
    try:
        return json.loads(value)
    except (TypeError, ValueError, json.JSONDecodeError):
        return default


def validate_email(email):
    return bool(
        re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email)
    )


def database_connection():
    connection = sqlite3.connect(
        DATABASE_PATH,
        timeout=30,
    )
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


@contextmanager
def database():
    connection = database_connection()
    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def audit_log(
    user_id,
    action,
    entity_type=None,
    entity_id=None,
    details=None,
):
    """Save an important application activity."""
    try:
        with database() as connection:
            connection.execute(
                """
                INSERT INTO audit_logs (
                    user_id, action, entity_type,
                    entity_id, details, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    user_id,
                    action,
                    entity_type,
                    str(entity_id) if entity_id is not None else None,
                    json.dumps(details or {}),
                    utc_now(),
                ),
            )
    except Exception as error:
        # An audit failure must not hide the original application result.
        print(f"Audit logging warning: {error}")


# ============================================================
# DATABASE INITIALIZATION AND MIGRATIONS
# ============================================================

def initialize_database():
    with database() as connection:

        connection.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
        """)

        connection.execute("""
            CREATE TABLE IF NOT EXISTS sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                token_hash TEXT NOT NULL UNIQUE,
                expires_at TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY(user_id) REFERENCES users(id)
                    ON DELETE CASCADE
            )
        """)

        connection.execute("""
            CREATE TABLE IF NOT EXISTS cases (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                filename TEXT NOT NULL,
                stored_filename TEXT,
                predicted_class TEXT NOT NULL,
                confidence REAL NOT NULL,
                class_scores TEXT NOT NULL,
                analysis_status TEXT NOT NULL,
                model_version TEXT,
                created_at TEXT NOT NULL
            )
        """)

        # Add new columns without deleting existing data.
        migrations = {
            "users": {
                "role": "TEXT NOT NULL DEFAULT 'user'",
                "is_active": "INTEGER NOT NULL DEFAULT 1",
            },
            "cases": {
                "stored_filename": "TEXT",
                "model_version": "TEXT",
                "user_id": "INTEGER",
                "patient_id": "INTEGER",
            },
        }

        for table, columns in migrations.items():
            existing = {
                row["name"]
                for row in connection.execute(
                    f"PRAGMA table_info({table})"
                ).fetchall()
            }

            for column, definition in columns.items():
                if column not in existing:
                    connection.execute(
                        f"ALTER TABLE {table} "
                        f"ADD COLUMN {column} {definition}"
                    )

        connection.execute("""
            CREATE TABLE IF NOT EXISTS patients (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                patient_code TEXT NOT NULL,
                name TEXT NOT NULL,
                age INTEGER,
                gender TEXT,
                notes TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                UNIQUE(user_id, patient_code),
                FOREIGN KEY(user_id) REFERENCES users(id)
                    ON DELETE CASCADE
            )
        """)

        connection.execute("""
            CREATE TABLE IF NOT EXISTS images (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                case_id INTEGER NOT NULL UNIQUE,
                user_id INTEGER NOT NULL,
                patient_id INTEGER,
                original_filename TEXT NOT NULL,
                stored_filename TEXT NOT NULL,
                content_type TEXT NOT NULL,
                file_size INTEGER NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY(case_id) REFERENCES cases(id)
                    ON DELETE CASCADE,
                FOREIGN KEY(user_id) REFERENCES users(id)
                    ON DELETE CASCADE,
                FOREIGN KEY(patient_id) REFERENCES patients(id)
                    ON DELETE SET NULL
            )
        """)

        connection.execute("""
            CREATE TABLE IF NOT EXISTS predictions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                case_id INTEGER NOT NULL UNIQUE,
                model_version TEXT NOT NULL,
                predicted_class TEXT NOT NULL,
                confidence REAL NOT NULL,
                class_scores TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY(case_id) REFERENCES cases(id)
                    ON DELETE CASCADE
            )
        """)

        connection.execute("""
            CREATE TABLE IF NOT EXISTS model_versions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                version TEXT NOT NULL UNIQUE,
                model_name TEXT NOT NULL,
                architecture TEXT NOT NULL,
                input_size TEXT NOT NULL,
                class_names TEXT NOT NULL,
                description TEXT,
                created_at TEXT NOT NULL
            )
        """)

        connection.execute("""
            CREATE TABLE IF NOT EXISTS audit_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                action TEXT NOT NULL,
                entity_type TEXT,
                entity_id TEXT,
                details TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY(user_id) REFERENCES users(id)
                    ON DELETE SET NULL
            )
        """)

        connection.execute("""
            CREATE INDEX IF NOT EXISTS idx_cases_created_at
            ON cases(created_at)
        """)

        connection.execute("""
            CREATE INDEX IF NOT EXISTS idx_cases_user_id
            ON cases(user_id)
        """)

        connection.execute("""
            CREATE INDEX IF NOT EXISTS idx_cases_patient_id
            ON cases(patient_id)
        """)

        connection.execute("""
            CREATE INDEX IF NOT EXISTS idx_sessions_token
            ON sessions(token_hash)
        """)

        connection.execute("""
            CREATE INDEX IF NOT EXISTS idx_audit_created_at
            ON audit_logs(created_at)
        """)

        connection.execute("""
            CREATE INDEX IF NOT EXISTS idx_audit_user_id
            ON audit_logs(user_id)
        """)

        # Register the currently deployed model.
        connection.execute(
            """
            INSERT OR IGNORE INTO model_versions (
                version, model_name, architecture,
                input_size, class_names, description, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                MODEL_VERSION,
                "DermAI EfficientNetB0",
                "EfficientNetB0",
                "224x224 RGB",
                json.dumps(CLASS_NAMES),
                "ONNX inference model used by the DermAI prototype.",
                utc_now(),
            ),
        )

        # Bootstrap the configured administrator.
        if ADMIN_EMAIL:
            connection.execute(
                """
                UPDATE users
                SET role = 'admin'
                WHERE lower(email) = ?
                """,
                (ADMIN_EMAIL,),
            )

        # Backfill image and prediction records for old analyses.
        old_cases = connection.execute("""
            SELECT *
            FROM cases
        """).fetchall()

        for case in old_cases:
            if case["stored_filename"] and case["user_id"]:
                connection.execute(
                    """
                    INSERT OR IGNORE INTO images (
                        case_id, user_id, patient_id,
                        original_filename, stored_filename,
                        content_type, file_size, created_at
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        case["id"],
                        case["user_id"],
                        case["patient_id"],
                        case["filename"],
                        case["stored_filename"],
                        (
                            "image/png"
                            if str(case["stored_filename"]).lower().endswith(".png")
                            else "image/jpeg"
                        ),
                        0,
                        case["created_at"],
                    ),
                )

            connection.execute(
                """
                INSERT OR IGNORE INTO predictions (
                    case_id, model_version, predicted_class,
                    confidence, class_scores, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    case["id"],
                    case["model_version"] or MODEL_VERSION,
                    case["predicted_class"],
                    case["confidence"],
                    case["class_scores"],
                    case["created_at"],
                ),
            )

    print("DermAI database initialized successfully.")


# ============================================================
# PASSWORD AND SESSION SECURITY
# ============================================================

def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)

    password_hash = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt,
        PASSWORD_ITERATIONS,
    )

    return salt.hex() + ":" + password_hash.hex()


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt_hex, expected_hash = stored_hash.split(":")
        salt = bytes.fromhex(salt_hex)

        actual_hash = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            salt,
            PASSWORD_ITERATIONS,
        ).hex()

        return hmac.compare_digest(actual_hash, expected_hash)

    except (ValueError, TypeError):
        return False


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def create_session(user_id: int):
    token = secrets.token_urlsafe(48)
    now = datetime.now(timezone.utc)
    expires = now + timedelta(days=SESSION_DAYS)

    with database() as connection:
        connection.execute(
            """
            INSERT INTO sessions (
                user_id, token_hash, expires_at, created_at
            )
            VALUES (?, ?, ?, ?)
            """,
            (
                user_id,
                hash_token(token),
                expires.isoformat(),
                now.isoformat(),
            ),
        )

    return token, expires.isoformat()


# ============================================================
# REQUEST MODELS
# ============================================================

class SignupRequest(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=8, max_length=128)


class PatientRequest(BaseModel):
    patient_code: str = Field(min_length=2, max_length=40)
    name: str = Field(min_length=2, max_length=100)
    age: int | None = Field(default=None, ge=0, le=120)
    gender: str | None = Field(default=None, max_length=30)
    notes: str | None = Field(default=None, max_length=2000)


class RoleRequest(BaseModel):
    role: str = Field(pattern="^(admin|user)$")


class PatientUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=100)
    age: int | None = Field(default=None, ge=0, le=120)
    gender: str | None = Field(default=None, max_length=30)
    notes: str | None = Field(default=None, max_length=2000)


# ============================================================
# AUTHENTICATION AND AUTHORIZATION
# ============================================================

def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
):
    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Please sign in to continue.",
        )

    token_hash = hash_token(credentials.credentials)

    with database() as connection:
        row = connection.execute(
            """
            SELECT
                users.id, users.name, users.email,
                users.created_at, users.role, users.is_active,
                sessions.expires_at
            FROM sessions
            JOIN users ON users.id = sessions.user_id
            WHERE sessions.token_hash = ?
            """,
            (token_hash,),
        ).fetchone()

        if row is None:
            raise HTTPException(
                status_code=401,
                detail="Your session is invalid. Please sign in again.",
            )

        expiry = datetime.fromisoformat(row["expires_at"])

        if expiry <= datetime.now(timezone.utc):
            connection.execute(
                "DELETE FROM sessions WHERE token_hash = ?",
                (token_hash,),
            )
            raise HTTPException(
                status_code=401,
                detail="Your session has expired. Please sign in again.",
            )

        if not row["is_active"]:
            raise HTTPException(
                status_code=403,
                detail="This account has been disabled.",
            )

        return {
            "id": row["id"],
            "name": row["name"],
            "email": row["email"],
            "created_at": row["created_at"],
            "role": row["role"],
        }


def require_admin(current_user=Depends(get_current_user)):
    if current_user["role"] != "admin":
        raise HTTPException(
            status_code=403,
            detail="Administrator access is required.",
        )
    return current_user


# ============================================================
# ONNX MODEL
# ============================================================

try:
    if not MODEL_PATH.exists():
        raise FileNotFoundError(f"Model not found: {MODEL_PATH}")

    model_session = ort.InferenceSession(
        str(MODEL_PATH),
        providers=["CPUExecutionProvider"],
    )

    input_name = model_session.get_inputs()[0].name
    output_name = model_session.get_outputs()[0].name

    print("DermAI EfficientNetB0 model loaded successfully.")

except Exception as error:
    raise RuntimeError(f"Could not load DermAI model: {error}")


# ============================================================
# IMAGE PREPROCESSING AND PREDICTION
# ============================================================

def predict_skin_condition(image_data: bytes):
    try:
        with Image.open(BytesIO(image_data)) as original:
            image = ImageOps.exif_transpose(original)
            image = image.convert("RGB")
            image = image.resize(
                IMAGE_SIZE,
                Image.Resampling.BILINEAR,
            )
            image_array = np.asarray(image, dtype=np.float32)

        # Keep the existing model input scale (0–255).
        image_array = np.expand_dims(image_array, axis=0)

        raw_output = model_session.run(
            [output_name],
            {input_name: image_array},
        )[0]

        scores = np.asarray(raw_output[0], dtype=np.float64)

        if scores.size != len(CLASS_NAMES):
            raise ValueError("Model output does not match six classes.")

        if not np.all(np.isfinite(scores)):
            raise ValueError("Model returned invalid prediction values.")

        if np.any(scores < 0) or not np.isclose(
            np.sum(scores), 1.0, atol=1e-3
        ):
            raise ValueError("Model output is not a valid probability vector.")

        ranked_indices = np.argsort(scores)[::-1][:3]
        predicted_index = int(ranked_indices[0])

        top_predictions = [
            {
                "class_name": CLASS_NAMES[int(index)],
                "score": round(float(scores[index]), 6),
                "display_name": CLASS_LABELS[CLASS_NAMES[int(index)]],
            }
            for index in ranked_indices
        ]

        class_scores = {
            CLASS_NAMES[index]: round(float(scores[index]), 6)
            for index in range(len(CLASS_NAMES))
        }

        return {
            "predicted_class": CLASS_NAMES[predicted_index],
            "confidence": round(float(scores[predicted_index]), 6),
            "class_scores": class_scores,
            "top_predictions": top_predictions,
        }

    except Exception as error:
        raise HTTPException(
            status_code=400,
            detail=f"Image analysis failed: {error}",
        )


# ============================================================
# CASE AND PREDICTION STORAGE
# ============================================================

def save_analysis(
    user_id,
    original_filename,
    stored_filename,
    prediction,
    patient_id,
    content_type,
    file_size,
):
    created_at = utc_now()

    with database() as connection:

        if patient_id is not None:
            patient = connection.execute(
                """
                SELECT id FROM patients
                WHERE id = ? AND user_id = ?
                """,
                (patient_id, user_id),
            ).fetchone()

            if patient is None:
                raise HTTPException(
                    status_code=404,
                    detail="Patient record not found.",
                )

        cursor = connection.execute(
            """
            INSERT INTO cases (
                user_id, patient_id, filename, stored_filename,
                predicted_class, confidence, class_scores,
                analysis_status, model_version, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                user_id,
                patient_id,
                original_filename,
                stored_filename,
                prediction["predicted_class"],
                prediction["confidence"],
                json.dumps(prediction["class_scores"]),
                "completed",
                MODEL_VERSION,
                created_at,
            ),
        )

        case_id = cursor.lastrowid

        connection.execute(
            """
            INSERT INTO images (
                case_id, user_id, patient_id,
                original_filename, stored_filename,
                content_type, file_size, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                case_id,
                user_id,
                patient_id,
                original_filename,
                stored_filename,
                content_type,
                file_size,
                created_at,
            ),
        )

        connection.execute(
            """
            INSERT INTO predictions (
                case_id, model_version, predicted_class,
                confidence, class_scores, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                case_id,
                MODEL_VERSION,
                prediction["predicted_class"],
                prediction["confidence"],
                json.dumps(prediction["class_scores"]),
                created_at,
            ),
        )

    audit_log(
        user_id,
        "analysis_completed",
        "case",
        case_id,
        {"filename": original_filename, "model": MODEL_VERSION},
    )

    return case_id, created_at


def format_case(row):
    item = dict(row)
    item["class_scores"] = safe_json(item.get("class_scores"), {})

    ranked = sorted(
        item["class_scores"].items(),
        key=lambda pair: pair[1],
        reverse=True,
    )[:3]

    item["top_predictions"] = [
        {
            "class_name": name,
            "score": score,
            "display_name": CLASS_LABELS.get(name, name),
        }
        for name, score in ranked
    ]

    item["display_name"] = CLASS_LABELS.get(
        item.get("predicted_class"),
        item.get("predicted_class"),
    )

    return item


# Initialize database only after all helpers are defined.
initialize_database()


# ============================================================
# GENERAL ENDPOINTS
# ============================================================

@app.get("/")
def home():
    return {
        "project": "DermAI",
        "message": "Welcome to DermAI API",
        "status": "running",
        "version": "5.0.0",
        "model": MODEL_VERSION,
        "documentation": "/docs",
    }


@app.get("/health")
def health_check():
    try:
        with database() as connection:
            connection.execute("SELECT 1").fetchone()
        database_status = "connected"
    except Exception:
        database_status = "unavailable"

    return {
        "status": (
            "healthy" if database_status == "connected" else "degraded"
        ),
        "project": "DermAI",
        "model": MODEL_VERSION,
        "model_loaded": model_session is not None,
        "database": database_status,
        "storage": (
            "available" if UPLOAD_DIR.exists() else "unavailable"
        ),
    }


@app.get("/about")
def about():
    return {
        "project": "DermAI",
        "description": "Educational skin image classification prototype.",
        "model": MODEL_VERSION,
        "architecture": "EfficientNetB0",
        "inference_runtime": "ONNX Runtime",
        "image_size": "224x224",
        "supported_formats": ["JPG", "PNG"],
        "maximum_upload_size_mb": 10,
        "classes": CLASS_NAMES,
        "class_labels": CLASS_LABELS,
        "class_mapping": {
            name: index for index, name in enumerate(CLASS_NAMES)
        },
        "disclaimer": DISCLAIMER,
    }


# ============================================================
# AUTHENTICATION ENDPOINTS
# ============================================================

@app.post("/auth/signup")
def signup(data: SignupRequest):
    name = data.name.strip()
    email = data.email.strip().lower()

    if len(name) < 2:
        raise HTTPException(
            status_code=400,
            detail="Please enter your full name.",
        )

    if not validate_email(email):
        raise HTTPException(
            status_code=400,
            detail="Please enter a valid email address.",
        )

    now = utc_now()
    role = "admin" if ADMIN_EMAIL and email == ADMIN_EMAIL else "user"

    try:
        with database() as connection:
            cursor = connection.execute(
                """
                INSERT INTO users (
                    name, email, password_hash, created_at, role
                )
                VALUES (?, ?, ?, ?, ?)
                """,
                (
                    name,
                    email,
                    hash_password(data.password),
                    now,
                    role,
                ),
            )
            user_id = cursor.lastrowid

        token, expires_at = create_session(user_id)

        audit_log(
            user_id,
            "account_created",
            "user",
            user_id,
            {"role": role},
        )

        return {
            "message": "Account created successfully.",
            "access_token": token,
            "token_type": "bearer",
            "expires_at": expires_at,
            "user": {
                "id": user_id,
                "name": name,
                "email": email,
                "role": role,
            },
        }

    except sqlite3.IntegrityError:
        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists.",
        )


@app.post("/auth/login")
def login(data: LoginRequest):
    email = data.email.strip().lower()

    with database() as connection:
        user = connection.execute(
            """
            SELECT id, name, email, password_hash,
                   created_at, role, is_active
            FROM users
            WHERE email = ?
            """,
            (email,),
        ).fetchone()

    if user is None or not verify_password(
        data.password,
        user["password_hash"],
    ):
        raise HTTPException(
            status_code=401,
            detail="Incorrect email or password.",
        )

    if not user["is_active"]:
        raise HTTPException(
            status_code=403,
            detail="This account has been disabled.",
        )

    token, expires_at = create_session(user["id"])

    audit_log(
        user["id"],
        "login",
        "user",
        user["id"],
    )

    return {
        "message": "Signed in successfully.",
        "access_token": token,
        "token_type": "bearer",
        "expires_at": expires_at,
        "user": {
            "id": user["id"],
            "name": user["name"],
            "email": user["email"],
            "role": user["role"],
        },
    }


@app.get("/auth/me")
def get_my_profile(current_user=Depends(get_current_user)):
    return {"user": current_user}


@app.post("/auth/logout")
def logout(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    current_user=Depends(get_current_user),
):
    with database() as connection:
        connection.execute(
            "DELETE FROM sessions WHERE token_hash = ?",
            (hash_token(credentials.credentials),),
        )

    audit_log(
        current_user["id"],
        "logout",
        "user",
        current_user["id"],
    )

    return {"message": "Signed out successfully."}


# ============================================================
# PATIENT MANAGEMENT
# ============================================================

@app.post("/patients")
def create_patient(
    data: PatientRequest,
    current_user=Depends(get_current_user),
):
    now = utc_now()

    try:
        with database() as connection:
            cursor = connection.execute(
                """
                INSERT INTO patients (
                    user_id, patient_code, name, age,
                    gender, notes, created_at, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    current_user["id"],
                    data.patient_code.strip(),
                    data.name.strip(),
                    data.age,
                    data.gender,
                    data.notes,
                    now,
                    now,
                ),
            )
            patient_id = cursor.lastrowid

        audit_log(
            current_user["id"],
            "patient_created",
            "patient",
            patient_id,
        )

        return {
            "message": "Patient created successfully.",
            "patient_id": patient_id,
        }

    except sqlite3.IntegrityError:
        raise HTTPException(
            status_code=409,
            detail="This patient code already exists in your account.",
        )


@app.get("/patients")
def list_patients(
    limit: int = Query(default=100, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    current_user=Depends(get_current_user),
):
    with database() as connection:
        rows = connection.execute(
            """
            SELECT
                p.*,
                COUNT(c.id) AS total_analyses
            FROM patients p
            LEFT JOIN cases c ON c.patient_id = p.id
            WHERE p.user_id = ?
            GROUP BY p.id
            ORDER BY p.id DESC
            LIMIT ? OFFSET ?
            """,
            (current_user["id"], limit, offset),
        ).fetchall()

    return {
        "patients": [dict(row) for row in rows],
        "returned": len(rows),
    }


@app.get("/patients/{patient_id}")
def get_patient(
    patient_id: int,
    current_user=Depends(get_current_user),
):
    with database() as connection:
        patient = connection.execute(
            """
            SELECT * FROM patients
            WHERE id = ? AND user_id = ?
            """,
            (patient_id, current_user["id"]),
        ).fetchone()

        if patient is None:
            raise HTTPException(
                status_code=404,
                detail="Patient record not found.",
            )

        cases = connection.execute(
            """
            SELECT id, filename, predicted_class,
                   confidence, analysis_status, created_at
            FROM cases
            WHERE patient_id = ? AND user_id = ?
            ORDER BY id DESC
            """,
            (patient_id, current_user["id"]),
        ).fetchall()

    return {
        "patient": dict(patient),
        "analyses": [dict(row) for row in cases],
    }


@app.patch("/patients/{patient_id}")
def update_patient(
    patient_id: int,
    data: PatientUpdateRequest,
    current_user=Depends(get_current_user),
):
    changes = data.model_dump(exclude_unset=True)

    if not changes:
        raise HTTPException(
            status_code=400,
            detail="No patient fields were provided.",
        )

    allowed_fields = {"name", "age", "gender", "notes"}
    if not set(changes).issubset(allowed_fields):
        raise HTTPException(
            status_code=400,
            detail="Invalid patient fields.",
        )

    for key, value in changes.items():
        if isinstance(value, str):
            changes[key] = value.strip()

    changes["updated_at"] = utc_now()

    assignments = ", ".join(
        f"{key} = ?" for key in changes
    )

    with database() as connection:
        cursor = connection.execute(
            f"""
            UPDATE patients
            SET {assignments}
            WHERE id = ? AND user_id = ?
            """,
            (
                *changes.values(),
                patient_id,
                current_user["id"],
            ),
        )

        if cursor.rowcount == 0:
            raise HTTPException(
                status_code=404,
                detail="Patient record not found.",
            )

    audit_log(
        current_user["id"],
        "patient_updated",
        "patient",
        patient_id,
    )

    return {"message": "Patient updated successfully."}


@app.delete("/patients/{patient_id}")
def delete_patient(
    patient_id: int,
    current_user=Depends(get_current_user),
):
    with database() as connection:
        cursor = connection.execute(
            """
            DELETE FROM patients
            WHERE id = ? AND user_id = ?
            """,
            (patient_id, current_user["id"]),
        )

        if cursor.rowcount == 0:
            raise HTTPException(
                status_code=404,
                detail="Patient record not found.",
            )

        # Existing analyses are retained but become unassigned.
        connection.execute(
            """
            UPDATE cases SET patient_id = NULL
            WHERE patient_id = ? AND user_id = ?
            """,
            (patient_id, current_user["id"]),
        )

        connection.execute(
            """
            UPDATE images SET patient_id = NULL
            WHERE patient_id = ? AND user_id = ?
            """,
            (patient_id, current_user["id"]),
        )

    audit_log(
        current_user["id"],
        "patient_deleted",
        "patient",
        patient_id,
    )

    return {"message": "Patient deleted. Existing analyses were preserved."}


# ============================================================
# IMAGE ANALYSIS
# ============================================================

@app.post("/upload-image")
async def upload_image(
    file: UploadFile = File(...),
    patient_id: int | None = Query(default=None, ge=1),
    current_user=Depends(get_current_user),
):
    if file.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Only JPG and PNG images are allowed.",
        )

    image_data = await file.read(MAX_FILE_SIZE + 1)

    if not image_data:
        raise HTTPException(
            status_code=400,
            detail="Uploaded image is empty.",
        )

    if len(image_data) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="Image must be smaller than 10 MB.",
        )

    try:
        with Image.open(BytesIO(image_data)) as image:
            if image.format not in ("JPEG", "PNG"):
                raise HTTPException(
                    status_code=400,
                    detail="The uploaded file is not a valid JPG or PNG.",
                )

            image.verify()

        with Image.open(BytesIO(image_data)) as image:
            if image.width < 32 or image.height < 32:
                raise HTTPException(
                    status_code=400,
                    detail="Image resolution is too small.",
                )

            if image.width * image.height > 25_000_000:
                raise HTTPException(
                    status_code=400,
                    detail="Image dimensions are too large.",
                )

    except HTTPException:
        raise
    except (
        UnidentifiedImageError,
        OSError,
        Image.DecompressionBombError,
    ):
        raise HTTPException(
            status_code=400,
            detail="Invalid or unsupported image file.",
        )

    if patient_id is not None:
        with database() as connection:
            patient = connection.execute(
                """
                SELECT id FROM patients
                WHERE id = ? AND user_id = ?
                """,
                (patient_id, current_user["id"]),
            ).fetchone()

        if patient is None:
            raise HTTPException(
                status_code=404,
                detail="Patient record not found.",
            )

    prediction = predict_skin_condition(image_data)

    extension = ALLOWED_CONTENT_TYPES[file.content_type]
    stored_filename = f"{uuid.uuid4().hex}{extension}"
    stored_path = UPLOAD_DIR / stored_filename

    original_filename = Path(
        file.filename or "uploaded_image"
    ).name[:255]

    try:
        stored_path.write_bytes(image_data)

        case_id, created_at = save_analysis(
            current_user["id"],
            original_filename,
            stored_filename,
            prediction,
            patient_id,
            file.content_type,
            len(image_data),
        )

    except Exception as error:
        if stored_path.exists():
            stored_path.unlink()

        if isinstance(error, HTTPException):
            raise

        raise HTTPException(
            status_code=500,
            detail=f"Could not save analysis: {error}",
        )

    return {
        "message": "Image analyzed and saved successfully!",
        "case_id": case_id,
        "filename": original_filename,
        "analysis_status": "completed",
        "model_version": MODEL_VERSION,
        "created_at": created_at,
        **prediction,
        "disclaimer": DISCLAIMER,
    }


# ============================================================
# USER ANALYSIS HISTORY
# ============================================================

@app.get("/history")
def get_analysis_history(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    current_user=Depends(get_current_user),
):
    with database() as connection:
        total_cases = connection.execute(
            """
            SELECT COUNT(*) AS total
            FROM cases
            WHERE user_id = ?
            """,
            (current_user["id"],),
        ).fetchone()["total"]

        rows = connection.execute(
            """
            SELECT
                id, filename, patient_id,
                predicted_class, confidence, class_scores,
                analysis_status, model_version, created_at
            FROM cases
            WHERE user_id = ?
            ORDER BY id DESC
            LIMIT ? OFFSET ?
            """,
            (current_user["id"], limit, offset),
        ).fetchall()

    history = [format_case(row) for row in rows]

    return {
        "total_cases": total_cases,
        "returned_cases": len(history),
        "limit": limit,
        "offset": offset,
        "history": history,
    }


@app.get("/history/{case_id}")
def get_analysis_details(
    case_id: int,
    current_user=Depends(get_current_user),
):
    with database() as connection:
        row = connection.execute(
            """
            SELECT
                id, filename, patient_id,
                predicted_class, confidence, class_scores,
                analysis_status, model_version, created_at
            FROM cases
            WHERE id = ? AND user_id = ?
            """,
            (case_id, current_user["id"]),
        ).fetchone()

    if row is None:
        raise HTTPException(
            status_code=404,
            detail="Analysis record not found.",
        )

    return format_case(row)


# ============================================================
# PDF REPORT
# ============================================================

@app.get("/history/{case_id}/report")
def generate_analysis_report(
    case_id: int,
    current_user=Depends(get_current_user),
):
    with database() as connection:
        row = connection.execute(
            """
            SELECT
                c.id, c.filename, c.stored_filename,
                c.patient_id, c.predicted_class, c.confidence,
                c.class_scores, c.analysis_status,
                c.model_version, c.created_at,
                p.name AS patient_name,
                p.patient_code AS patient_code
            FROM cases c
            LEFT JOIN patients p ON p.id = c.patient_id
            WHERE c.id = ? AND c.user_id = ?
            """,
            (case_id, current_user["id"]),
        ).fetchone()

    if row is None:
        raise HTTPException(
            status_code=404,
            detail="Analysis record not found.",
        )

    case = dict(row)
    class_scores = safe_json(case["class_scores"])

    if not isinstance(class_scores, dict):
        raise HTTPException(
            status_code=500,
            detail="Stored prediction data is invalid.",
        )

    ranked_scores = sorted(
        class_scores.items(),
        key=lambda item: float(item[1]),
        reverse=True,
    )[:3]

    pdf_buffer = BytesIO()

    document = SimpleDocTemplate(
        pdf_buffer,
        pagesize=A4,
        rightMargin=42,
        leftMargin=42,
        topMargin=42,
        bottomMargin=42,
    )

    styles = getSampleStyleSheet()

    title_style = ParagraphStyle(
        "DermAITitle",
        parent=styles["Title"],
        textColor=colors.HexColor("#0F766E"),
        fontSize=22,
        leading=27,
        spaceAfter=8,
    )

    section_style = ParagraphStyle(
        "DermAISection",
        parent=styles["Heading2"],
        textColor=colors.HexColor("#0F766E"),
        spaceBefore=14,
        spaceAfter=7,
    )

    story = [
        Paragraph("DermAI Analysis Report", title_style),
        Paragraph(
            "Educational Skin Image Classification Prototype",
            styles["Normal"],
        ),
        Spacer(1, 16),
        Paragraph("Analysis Information", section_style),
    ]

    info_rows = [
        ["Analysis ID", str(case["id"])],
        ["Original image", escape(str(case["filename"]))],
        ["Patient", escape(str(case.get("patient_name") or "Not assigned"))],
        ["Patient code", escape(str(case.get("patient_code") or "Not assigned"))],
        ["Analysis date (UTC)", escape(str(case["created_at"]))],
        ["Status", escape(str(case["analysis_status"]))],
        ["Model version", escape(str(case.get("model_version") or MODEL_VERSION))],
    ]

    info_table = Table(
        info_rows,
        colWidths=[145, 340],
    )

    info_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#E6F4F1")),
        ("TEXTCOLOR", (0, 0), (0, -1), colors.HexColor("#134E4A")),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
        ("PADDING", (0, 0), (-1, -1), 8),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
    ]))

    story.append(info_table)

    stored_filename = case.get("stored_filename")

    if stored_filename:
        image_path = UPLOAD_DIR / Path(stored_filename).name

        if image_path.parent == UPLOAD_DIR and image_path.is_file():
            story.extend([
                Paragraph("Uploaded Image", section_style),
                PDFImage(
                    str(image_path),
                    width=2.6 * inch,
                    height=2.6 * inch,
                    kind="proportional",
                ),
                Spacer(1, 8),
            ])

    story.append(Paragraph("Prediction Result", section_style))

    confidence = float(case["confidence"]) * 100

    prediction_table = Table([
        ["Predicted class", escape(str(case["predicted_class"]))],
        [
            "Class description",
            escape(CLASS_LABELS.get(case["predicted_class"], "Unavailable")),
        ],
        ["Model score", f"{confidence:.2f}%"],
    ], colWidths=[145, 340])

    prediction_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#E6F4F1")),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
        ("PADDING", (0, 0), (-1, -1), 8),
    ]))

    story.append(prediction_table)
    story.append(Paragraph("Top Predictions", section_style))

    top_rows = [["Class", "Model score"]]

    for class_name, score in ranked_scores:
        top_rows.append([
            escape(str(class_name)),
            f"{float(score) * 100:.2f}%",
        ])

    top_table = Table(top_rows, colWidths=[240, 245])

    top_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0F766E")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
        ("PADDING", (0, 0), (-1, -1), 8),
    ]))

    story.append(top_table)

    story.extend([
        Spacer(1, 16),
        Paragraph("Medical Disclaimer", section_style),
        Paragraph(escape(DISCLAIMER), styles["BodyText"]),
        Spacer(1, 12),
        Paragraph(
            "Model scores are experimental outputs and are not "
            "clinically validated probabilities.",
            styles["BodyText"],
        ),
        Spacer(1, 12),
        Paragraph(
            "Generated by DermAI - Educational Prototype",
            styles["Italic"],
        ),
    ])

    try:
        document.build(story)
    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Could not generate PDF report: {error}",
        )

    pdf_buffer.seek(0)

    return StreamingResponse(
        pdf_buffer,
        media_type="application/pdf",
        headers={
            "Content-Disposition":
                f'attachment; filename="DermAI_Analysis_{case_id}.pdf"'
        },
    )


# ============================================================
# DELETE ANALYSIS
# ============================================================

@app.delete("/history/{case_id}")
def delete_analysis(
    case_id: int,
    current_user=Depends(get_current_user),
):
    with database() as connection:
        row = connection.execute(
            """
            SELECT stored_filename
            FROM cases
            WHERE id = ? AND user_id = ?
            """,
            (case_id, current_user["id"]),
        ).fetchone()

        if row is None:
            raise HTTPException(
                status_code=404,
                detail="Analysis record not found.",
            )

        stored_filename = row["stored_filename"]

        connection.execute(
            """
            DELETE FROM cases
            WHERE id = ? AND user_id = ?
            """,
            (case_id, current_user["id"]),
        )

    if stored_filename:
        image_path = UPLOAD_DIR / Path(stored_filename).name

        try:
            if image_path.parent == UPLOAD_DIR and image_path.is_file():
                image_path.unlink()
        except OSError:
            print(f"Could not delete stored image: {stored_filename}")

    audit_log(
        current_user["id"],
        "analysis_deleted",
        "case",
        case_id,
    )

    return {
        "message": "Analysis record deleted successfully.",
        "deleted_case_id": case_id,
    }


# ============================================================
# USER ANALYTICS
# ============================================================

@app.get("/analytics/overview")
def user_analytics(current_user=Depends(get_current_user)):
    with database() as connection:
        total = connection.execute(
            """
            SELECT COUNT(*) AS total
            FROM cases WHERE user_id = ?
            """,
            (current_user["id"],),
        ).fetchone()["total"]

        distribution = connection.execute(
            """
            SELECT predicted_class, COUNT(*) AS total
            FROM cases
            WHERE user_id = ?
            GROUP BY predicted_class
            ORDER BY total DESC
            """,
            (current_user["id"],),
        ).fetchall()

        recent = connection.execute(
            """
            SELECT COUNT(*) AS total
            FROM cases
            WHERE user_id = ?
            AND created_at >= ?
            """,
            (
                current_user["id"],
                (datetime.now(timezone.utc) - timedelta(days=7)).isoformat(),
            ),
        ).fetchone()["total"]

        patient_count = connection.execute(
            """
            SELECT COUNT(*) AS total
            FROM patients WHERE user_id = ?
            """,
            (current_user["id"],),
        ).fetchone()["total"]

    return {
        "total_analyses": total,
        "analyses_last_7_days": recent,
        "total_patients": patient_count,
        "class_distribution": [
            {
                "class_name": row["predicted_class"],
                "display_name": CLASS_LABELS.get(
                    row["predicted_class"],
                    row["predicted_class"],
                ),
                "count": row["total"],
            }
            for row in distribution
        ],
    }


# ============================================================
# MODEL INFORMATION
# ============================================================

@app.get("/models")
def list_models(current_user=Depends(get_current_user)):
    with database() as connection:
        rows = connection.execute(
            """
            SELECT *
            FROM model_versions
            ORDER BY id DESC
            """
        ).fetchall()

    result = []

    for row in rows:
        item = dict(row)
        item["class_names"] = safe_json(item["class_names"], [])
        result.append(item)

    return {"models": result, "active_model": MODEL_VERSION}


# ============================================================
# ADMINISTRATOR ENDPOINTS
# ============================================================

@app.get("/admin/overview")
def admin_overview(admin=Depends(require_admin)):
    with database() as connection:
        users = connection.execute(
            "SELECT COUNT(*) AS total FROM users"
        ).fetchone()["total"]

        active_users = connection.execute(
            """
            SELECT COUNT(*) AS total
            FROM users WHERE is_active = 1
            """
        ).fetchone()["total"]

        patients = connection.execute(
            "SELECT COUNT(*) AS total FROM patients"
        ).fetchone()["total"]

        cases = connection.execute(
            "SELECT COUNT(*) AS total FROM cases"
        ).fetchone()["total"]

        images = connection.execute(
            "SELECT COUNT(*) AS total FROM images"
        ).fetchone()["total"]

        distribution = connection.execute(
            """
            SELECT predicted_class, COUNT(*) AS total
            FROM cases
            GROUP BY predicted_class
            ORDER BY total DESC
            """
        ).fetchall()

        recent_cases = connection.execute(
            """
            SELECT COUNT(*) AS total
            FROM cases
            WHERE created_at >= ?
            """,
            (
                (datetime.now(timezone.utc) - timedelta(days=7)).isoformat(),
            ),
        ).fetchone()["total"]

    return {
        "total_users": users,
        "active_users": active_users,
        "total_patients": patients,
        "total_analyses": cases,
        "total_images": images,
        "analyses_last_7_days": recent_cases,
        "model_version": MODEL_VERSION,
        "class_distribution": [
            {
                "class_name": row["predicted_class"],
                "display_name": CLASS_LABELS.get(
                    row["predicted_class"],
                    row["predicted_class"],
                ),
                "count": row["total"],
            }
            for row in distribution
        ],
    }


@app.get("/admin/users")
def admin_list_users(
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    admin=Depends(require_admin),
):
    with database() as connection:
        rows = connection.execute(
            """
            SELECT
                u.id, u.name, u.email, u.role,
                u.is_active, u.created_at,
                COUNT(c.id) AS total_analyses
            FROM users u
            LEFT JOIN cases c ON c.user_id = u.id
            GROUP BY u.id
            ORDER BY u.id DESC
            LIMIT ? OFFSET ?
            """,
            (limit, offset),
        ).fetchall()

    return {
        "users": [dict(row) for row in rows],
        "returned": len(rows),
    }


@app.patch("/admin/users/{user_id}/role")
def admin_change_role(
    user_id: int,
    data: RoleRequest,
    admin=Depends(require_admin),
):
    with database() as connection:
        target = connection.execute(
            "SELECT id, role FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()

        if target is None:
            raise HTTPException(
                status_code=404,
                detail="User not found.",
            )

        if user_id == admin["id"] and data.role != "admin":
            raise HTTPException(
                status_code=400,
                detail="You cannot remove your own administrator role.",
            )

        connection.execute(
            "UPDATE users SET role = ? WHERE id = ?",
            (data.role, user_id),
        )

    audit_log(
        admin["id"],
        "user_role_changed",
        "user",
        user_id,
        {"new_role": data.role},
    )

    return {
        "message": "User role updated successfully.",
        "user_id": user_id,
        "role": data.role,
    }


@app.patch("/admin/users/{user_id}/status")
def admin_change_user_status(
    user_id: int,
    is_active: bool = Query(...),
    admin=Depends(require_admin),
):
    if user_id == admin["id"] and not is_active:
        raise HTTPException(
            status_code=400,
            detail="You cannot disable your own account.",
        )

    with database() as connection:
        cursor = connection.execute(
            """
            UPDATE users
            SET is_active = ?
            WHERE id = ?
            """,
            (1 if is_active else 0, user_id),
        )

        if cursor.rowcount == 0:
            raise HTTPException(
                status_code=404,
                detail="User not found.",
            )

        if not is_active:
            connection.execute(
                "DELETE FROM sessions WHERE user_id = ?",
                (user_id,),
            )

    audit_log(
        admin["id"],
        "user_status_changed",
        "user",
        user_id,
        {"is_active": is_active},
    )

    return {
        "message": "User account status updated.",
        "user_id": user_id,
        "is_active": is_active,
    }


@app.get("/admin/audit-logs")
def admin_audit_logs(
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    admin=Depends(require_admin),
):
    with database() as connection:
        rows = connection.execute(
            """
            SELECT
                a.id, a.user_id, u.name AS user_name,
                u.email AS user_email, a.action,
                a.entity_type, a.entity_id,
                a.details, a.created_at
            FROM audit_logs a
            LEFT JOIN users u ON u.id = a.user_id
            ORDER BY a.id DESC
            LIMIT ? OFFSET ?
            """,
            (limit, offset),
        ).fetchall()

    logs = []

    for row in rows:
        item = dict(row)
        item["details"] = safe_json(item["details"], {})
        logs.append(item)

    return {"logs": logs, "returned": len(logs)}


@app.get("/admin/cases")
def admin_list_cases(
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    admin=Depends(require_admin),
):
    with database() as connection:
        rows = connection.execute(
            """
            SELECT
                c.id, c.filename, c.predicted_class,
                c.confidence, c.analysis_status,
                c.model_version, c.created_at,
                u.name AS user_name,
                u.email AS user_email,
                p.name AS patient_name
            FROM cases c
            LEFT JOIN users u ON u.id = c.user_id
            LEFT JOIN patients p ON p.id = c.patient_id
            ORDER BY c.id DESC
            LIMIT ? OFFSET ?
            """,
            (limit, offset),
        ).fetchall()

    return {
        "cases": [dict(row) for row in rows],
        "returned": len(rows),
    }


# ============================================================
# END
# ============================================================

