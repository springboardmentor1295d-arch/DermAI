"""Database tables for users, cases, images, predictions, and clinical reports.

`users`, `roles`, `cases`, `case_images`, `predictions`, and `case_reports` are active database models.
"""
import uuid
from datetime import datetime, timezone

from sqlalchemy import (JSON, Boolean, CheckConstraint, DateTime, Float, ForeignKey, Integer, String,
                        UniqueConstraint, select)
from sqlalchemy.orm import Mapped, Session, mapped_column, relationship

from .db import Base

ROLE_NAMES = ("patient", "clinician", "researcher", "ml_engineer", "admin")  # the 5 roles in the SRS
CASE_STATUSES = ("created", "uploaded", "processing", "completed", "failed")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_id() -> str:
    return str(uuid.uuid4())


class Role(Base):
    __tablename__ = "roles"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(32), unique=True)


class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    email: Mapped[str] = mapped_column(String(254), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))  # never the password itself
    role_id: Mapped[int] = mapped_column(ForeignKey("roles.id"), index=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    role: Mapped["Role"] = relationship()


class Case(Base):
    __tablename__ = "cases"
    __table_args__ = (
        CheckConstraint("status IN ('created','uploaded','processing','completed','failed')", name="ck_cases_status"),
    )
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)  # every case has an owner
    status: Mapped[str] = mapped_column(String(16), default="created", index=True)
    failure_code: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
    images: Mapped[list["CaseImage"]] = relationship(back_populates="case", cascade="all, delete-orphan",
                                                     order_by="CaseImage.created_at")
    reports: Mapped[list["CaseReport"]] = relationship(back_populates="case", cascade="all, delete-orphan",
                                                       order_by="CaseReport.created_at.desc()")


class CaseImage(Base):
    __tablename__ = "case_images"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    case_id: Mapped[str] = mapped_column(ForeignKey("cases.id", ondelete="CASCADE"), index=True)
    storage_key: Mapped[str] = mapped_column(String(255), unique=True)  # where the file lives; bytes are NOT in the DB
    # Display only. Sanitised, never used as a path. File names can contain personal names.
    original_filename: Mapped[str | None] = mapped_column(String(120), nullable=True)
    content_type: Mapped[str] = mapped_column(String(32))
    size_bytes: Mapped[int] = mapped_column(Integer)
    width: Mapped[int] = mapped_column(Integer)
    height: Mapped[int] = mapped_column(Integer)
    sha256: Mapped[str] = mapped_column(String(64), index=True)
    # Technical image-quality result. NULL for images uploaded before this feature existed.
    quality_status: Mapped[str | None] = mapped_column(String(24), nullable=True)
    quality_json: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    heatmap_storage_key: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    case: Mapped["Case"] = relationship(back_populates="images")
    predictions: Mapped[list["Prediction"]] = relationship(back_populates="image", cascade="all, delete-orphan",
                                                           order_by="Prediction.created_at.desc()")


class ModelVersion(Base):
    __tablename__ = "model_versions"
    __table_args__ = (UniqueConstraint("name", "version", name="uq_model_name_version"),)
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    name: Mapped[str] = mapped_column(String(64))
    version: Mapped[str] = mapped_column(String(32))
    framework: Mapped[str | None] = mapped_column(String(32), nullable=True)
    training_dataset: Mapped[str | None] = mapped_column(String(128), nullable=True)  # e.g. dataset + split version
    artifact_uri: Mapped[str | None] = mapped_column(String(255), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Prediction(Base):
    """One model output for one image. Re-analysis adds a NEW row (history is kept)."""
    __tablename__ = "predictions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    image_id: Mapped[str] = mapped_column(ForeignKey("case_images.id", ondelete="CASCADE"), index=True)
    model_version_id: Mapped[str] = mapped_column(ForeignKey("model_versions.id"), index=True)
    predicted_class: Mapped[str] = mapped_column(String(32))
    confidence: Mapped[float] = mapped_column(Float)  # raw model score, NOT a calibrated probability
    top_n: Mapped[list | None] = mapped_column(JSON, nullable=True)
    all_probabilities: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    quality_label: Mapped[str | None] = mapped_column(String(16), nullable=True)
    risk_category: Mapped[str | None] = mapped_column(String(32), nullable=True)  # NULL unless a validated rule exists
    risk_triage_json: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    image: Mapped["CaseImage"] = relationship(back_populates="predictions")
    model_version: Mapped["ModelVersion"] = relationship()


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    action: Mapped[str] = mapped_column(String(64))
    entity_type: Mapped[str | None] = mapped_column(String(32), nullable=True)
    entity_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    detail: Mapped[dict | None] = mapped_column(JSON, nullable=True)  # never image content or personal data
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class CaseReport(Base):
    """Structured clinical and educational report generated for a case prediction."""
    __tablename__ = "case_reports"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    case_id: Mapped[str] = mapped_column(ForeignKey("cases.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    prediction_id: Mapped[str | None] = mapped_column(ForeignKey("predictions.id", ondelete="SET NULL"), nullable=True)
    title: Mapped[str] = mapped_column(String(128))
    summary_json: Mapped[dict] = mapped_column(JSON)
    explanation_json: Mapped[dict] = mapped_column(JSON)
    precautions_json: Mapped[dict] = mapped_column(JSON)
    next_steps_json: Mapped[dict] = mapped_column(JSON)
    checklist_json: Mapped[dict] = mapped_column(JSON)
    educational_content_json: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    llm_explanation_json: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    user_notes: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    source: Mapped[str] = mapped_column(String(32), default="clinical_rules_engine")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    case: Mapped["Case"] = relationship(back_populates="reports")
    user: Mapped["User"] = relationship()
    prediction: Mapped["Prediction | None"] = relationship()


def seed_roles(session: Session) -> None:
    """Insert the five SRS roles if they are missing (safe to call on every start)."""
    existing = set(session.scalars(select(Role.name)))
    for name in ROLE_NAMES:
        if name not in existing:
            session.add(Role(name=name))
    session.commit()


def seed_default_users(session: Session) -> None:
    """Insert standard demonstration accounts (doctor, admin, patient) if missing."""
    from .passwords import hash_password

    roles = {r.name: r.id for r in session.scalars(select(Role)).all()}
    defaults = [
        ("doctor@dermai.com", "DoctorPass123", "clinician"),
        ("admin@dermai.com", "AdminPass123", "admin"),
        ("patient@dermai.com", "PatientPass123", "patient"),
    ]
    for email, password, role_name in defaults:
        if role_name not in roles:
            continue
        user = session.scalar(select(User).where(User.email == email))
        if user is None:
            user = User(
                email=email,
                password_hash=hash_password(password),
                role_id=roles[role_name],
                is_active=True,
            )
            session.add(user)
    session.commit()
