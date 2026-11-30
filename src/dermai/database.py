
import os
import sqlite3
import json
from datetime import datetime, timezone
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DATABASE_PATH = Path(
    os.environ.get(
        "DERMAI_DATABASE_PATH",
        str(PROJECT_ROOT / "storage" / "dermai.sqlite3"),
    )
)


def get_connection():
    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DATABASE_PATH)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def initialize_database():
    with get_connection() as connection:
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                user_id TEXT PRIMARY KEY,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'patient',
                display_name TEXT,
                approval_status TEXT NOT NULL DEFAULT 'approved',
                created_at TEXT NOT NULL
            )
            """
        )

        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS cases (
                case_id TEXT PRIMARY KEY,
                image_id TEXT NOT NULL UNIQUE,
                storage_name TEXT NOT NULL UNIQUE,
                created_at TEXT NOT NULL,
                status TEXT NOT NULL,
                image_format TEXT NOT NULL,
                width INTEGER NOT NULL,
                height INTEGER NOT NULL,
                size_bytes INTEGER NOT NULL,
                user_id TEXT REFERENCES users(user_id),
                reviewed_by TEXT REFERENCES users(user_id),
                reviewed_at TEXT
            )
            """
        )

        # Safely migrate databases created with the previous schema.
        columns = {
            row["name"]
            for row in connection.execute(
                "PRAGMA table_info(cases)"
            ).fetchall()
        }

        if "user_id" not in columns:
            connection.execute(
                "ALTER TABLE cases ADD COLUMN user_id TEXT "
                "REFERENCES users(user_id)"
            )

        user_columns = {
            row["name"]
            for row in connection.execute(
                "PRAGMA table_info(users)"
            ).fetchall()
        }
        if "role" not in user_columns:
            connection.execute(
                "ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'patient'"
            )
        if "display_name" not in user_columns:
            connection.execute(
                "ALTER TABLE users ADD COLUMN display_name TEXT"
            )
        if "approval_status" not in user_columns:
            connection.execute(
                "ALTER TABLE users ADD COLUMN approval_status TEXT "
                "NOT NULL DEFAULT 'approved'"
            )

        connection.execute(
            "CREATE INDEX IF NOT EXISTS idx_cases_user_id "
            "ON cases(user_id)"
        )
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS predictions (
                prediction_id TEXT PRIMARY KEY,
                case_id TEXT NOT NULL UNIQUE REFERENCES cases(case_id)
                    ON DELETE CASCADE,
                model_name TEXT NOT NULL,
                predicted_class TEXT NOT NULL,
                confidence REAL NOT NULL,
                probabilities_json TEXT,
                created_at TEXT NOT NULL
            )
            """
        )
        prediction_columns = {
            row["name"]
            for row in connection.execute(
                "PRAGMA table_info(predictions)"
            ).fetchall()
        }
        if "probabilities_json" not in prediction_columns:
            connection.execute(
                "ALTER TABLE predictions ADD COLUMN probabilities_json TEXT"
            )
        connection.execute(
            "CREATE INDEX IF NOT EXISTS idx_predictions_case_id "
            "ON predictions(case_id)"
        )
        case_columns = {
            row["name"]
            for row in connection.execute(
                "PRAGMA table_info(cases)"
            ).fetchall()
        }
        if "reviewed_by" not in case_columns:
            connection.execute(
                "ALTER TABLE cases ADD COLUMN reviewed_by TEXT REFERENCES users(user_id)"
            )
        if "reviewed_at" not in case_columns:
            connection.execute(
                "ALTER TABLE cases ADD COLUMN reviewed_at TEXT"
            )
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS audit_logs (
                activity_id TEXT PRIMARY KEY,
                user_id TEXT REFERENCES users(user_id),
                role TEXT,
                action TEXT NOT NULL,
                case_id TEXT REFERENCES cases(case_id),
                status TEXT NOT NULL,
                details TEXT,
                created_at TEXT NOT NULL
            )
            """
        )
        connection.execute(
            "CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at "
            "ON audit_logs(created_at)"
        )


def create_user(
    user_id,
    email,
    password_hash,
    role="patient",
    display_name=None,
    approval_status="approved",
):
    created_at = datetime.now(timezone.utc).isoformat()

    with get_connection() as connection:
        connection.execute(
            """
            INSERT INTO users (
                user_id, email, password_hash, role, display_name,
                approval_status, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                user_id,
                email.strip().lower(),
                password_hash,
                role,
                display_name,
                approval_status,
                created_at,
            ),
        )

    return get_user_by_id(user_id)


def approve_clinician(user_id):
    with get_connection() as connection:
        cursor = connection.execute(
            """
            UPDATE users
            SET approval_status = 'approved'
            WHERE user_id = ? AND role = 'clinician'
                AND approval_status = 'pending'
            """,
            (user_id,),
        )

    return get_user_by_id(user_id) if cursor.rowcount == 1 else None


def update_user_profile(user_id, email, display_name):
    with get_connection() as connection:
        connection.execute(
            "UPDATE users SET email = ?, display_name = ? WHERE user_id = ?",
            (email.strip().lower(), display_name.strip() or None, user_id),
        )
    return get_user_by_id(user_id)


def update_user_password(user_id, password_hash):
    with get_connection() as connection:
        connection.execute(
            "UPDATE users SET password_hash = ? WHERE user_id = ?",
            (password_hash, user_id),
        )


def get_user_by_email(email):
    with get_connection() as connection:
        row = connection.execute(
            "SELECT * FROM users WHERE email = ?",
            (email.strip().lower(),),
        ).fetchone()

    return dict(row) if row else None


def get_user_by_id(user_id):
    with get_connection() as connection:
        row = connection.execute(
            "SELECT * FROM users WHERE user_id = ?",
            (user_id,),
        ).fetchone()

    return dict(row) if row else None


def create_case(
    case_id,
    image_id,
    storage_name,
    image_format,
    width,
    height,
    size_bytes,
    user_id=None,
):
    created_at = datetime.now(timezone.utc).isoformat()

    with get_connection() as connection:
        connection.execute(
            """
            INSERT INTO cases (
                case_id, image_id, storage_name, created_at,
                status, image_format, width, height, size_bytes,
                user_id
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                case_id,
                image_id,
                storage_name,
                created_at,
                "UPLOADED",
                image_format,
                width,
                height,
                size_bytes,
                user_id,
            ),
        )

    return get_case(case_id)


def get_case(case_id):
    with get_connection() as connection:
        row = connection.execute(
            "SELECT * FROM cases WHERE case_id = ?",
            (case_id,),
        ).fetchone()

    return dict(row) if row else None


def review_case(case_id, reviewer_id, reviewed_at):
    with get_connection() as connection:
        connection.execute(
            """
            UPDATE cases
            SET status = 'REVIEWED', reviewed_by = ?, reviewed_at = ?
            WHERE case_id = ? AND status != 'REVIEWED'
            """,
            (reviewer_id, reviewed_at, case_id),
        )
        changed = connection.execute("SELECT changes()").fetchone()[0]
    return get_case(case_id) if changed else None


def get_cases_for_user(user_id):
    with get_connection() as connection:
        rows = connection.execute(
            """
            SELECT *
            FROM cases
            WHERE user_id = ?
            ORDER BY created_at DESC
            """,
            (user_id,),
        ).fetchall()

    return [dict(row) for row in rows]


def get_all_cases():
    with get_connection() as connection:
        rows = connection.execute(
            "SELECT * FROM cases ORDER BY created_at DESC"
        ).fetchall()

    return [dict(row) for row in rows]


def create_prediction(
    prediction_id,
    case_id,
    model_name,
    predicted_class,
    confidence,
    probabilities=None,
):
    created_at = datetime.now(timezone.utc).isoformat()
    with get_connection() as connection:
        connection.execute(
            """
            INSERT INTO predictions (
                prediction_id, case_id, model_name, predicted_class,
                confidence,                 probabilities_json, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(case_id) DO UPDATE SET
                model_name = excluded.model_name,
                predicted_class = excluded.predicted_class,
                confidence = excluded.confidence,
                probabilities_json = excluded.probabilities_json,
                created_at = excluded.created_at
            """,
            (
                prediction_id,
                case_id,
                model_name,
                predicted_class,
                confidence,
                json.dumps(probabilities) if probabilities is not None else None,
                created_at,
            ),
        )
    return get_prediction_for_case(case_id)


def get_prediction_for_case(case_id):
    with get_connection() as connection:
        row = connection.execute(
            "SELECT * FROM predictions WHERE case_id = ?",
            (case_id,),
        ).fetchone()
    if not row:
        return None
    prediction = dict(row)
    raw_probabilities = prediction.pop("probabilities_json", None)
    if raw_probabilities:
        prediction["probabilities"] = json.loads(raw_probabilities)
    return prediction


def get_predictions_for_user(user_id):
    with get_connection() as connection:
        rows = connection.execute(
            """
            SELECT p.*
            FROM predictions p
            JOIN cases c ON c.case_id = p.case_id
            WHERE c.user_id = ?
            ORDER BY p.created_at DESC
            """,
            (user_id,),
        ).fetchall()
    predictions = []
    for row in rows:
        prediction = dict(row)
        raw_probabilities = prediction.pop("probabilities_json", None)
        if raw_probabilities:
            prediction["probabilities"] = json.loads(raw_probabilities)
        predictions.append(prediction)
    return predictions


def get_all_predictions():
    with get_connection() as connection:
        rows = connection.execute(
            """
            SELECT p.*
            FROM predictions p
            JOIN cases c ON c.case_id = p.case_id
            ORDER BY p.created_at DESC
            """
        ).fetchall()
    predictions = []
    for row in rows:
        prediction = dict(row)
        raw_probabilities = prediction.pop("probabilities_json", None)
        if raw_probabilities:
            prediction["probabilities"] = json.loads(raw_probabilities)
        predictions.append(prediction)
    return predictions


def get_all_reports():
    with get_connection() as connection:
        rows = connection.execute(
            """
            SELECT p.prediction_id, p.case_id, p.model_name,
                   p.predicted_class, p.confidence, p.probabilities_json,
                   p.created_at, c.status, c.created_at AS case_created_at,
                   c.width, c.height, c.image_format, c.reviewed_by,
                   c.reviewed_at, u.user_id AS patient_id, u.email AS patient_email
            FROM predictions p
            JOIN cases c ON c.case_id = p.case_id
            LEFT JOIN users u ON u.user_id = c.user_id
            ORDER BY p.created_at DESC
            """
        ).fetchall()
    reports = []
    for row in rows:
        report = dict(row)
        raw_probabilities = report.pop("probabilities_json", None)
        if raw_probabilities:
            report["probabilities"] = json.loads(raw_probabilities)
        reports.append(report)
    return reports


def create_audit_log(
    activity_id,
    user_id,
    role,
    action,
    status,
    case_id=None,
    details=None,
):
    created_at = datetime.now(timezone.utc).isoformat()
    with get_connection() as connection:
        connection.execute(
            """
            INSERT INTO audit_logs (
                activity_id, user_id, role, action, case_id,
                status, details, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                activity_id,
                user_id,
                role,
                action,
                case_id,
                status,
                details,
                created_at,
            ),
        )


def get_audit_logs(search=None, role=None, action=None, date_from=None, date_to=None):
    clauses = []
    values = []
    if search:
        clauses.append(
            "(activity_id LIKE ? OR user_id LIKE ? OR action LIKE ? OR case_id LIKE ?)"
        )
        term = f"%{search}%"
        values.extend([term, term, term, term])
    if role:
        clauses.append("role = ?")
        values.append(role)
    if action:
        clauses.append("action = ?")
        values.append(action)
    if date_from:
        clauses.append("created_at >= ?")
        values.append(date_from)
    if date_to:
        clauses.append("created_at < ?")
        values.append(date_to)
    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    with get_connection() as connection:
        rows = connection.execute(
            f"""
            SELECT activity_id, user_id, role, action, case_id,
                   status, details, created_at
            FROM audit_logs
            {where}
            ORDER BY created_at DESC
            LIMIT 500
            """,
            values,
        ).fetchall()
    return [dict(row) for row in rows]
