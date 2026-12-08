"""Clinician / Dermatologist review endpoints.

Allows clinicians and dermatologists to review high-risk triage queues across patients,
inspect case predictions and heatmaps, and record clinical review notes and verdicts.
"""
import logging
from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from .deps import get_db, require_role
from .errors import AppError
from .models import AuditLog, Case, CaseImage, CaseReport, Prediction, User

log = logging.getLogger("dermai")
router = APIRouter(prefix="/api/v1/clinician", tags=["clinician"])

require_clinician = require_role("clinician", "admin")


def _as_utc(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


class ClinicianNoteRequest(BaseModel):
    notes: str = Field(..., min_length=1, max_length=2000, description="Clinician evaluation notes")
    verdict: str | None = Field(None, max_length=64, description="Clinical triage verdict (e.g. Confirmed, Biopsy Recommended, Benign, Follow-up Needed)")


class ClinicianStatsOut(BaseModel):
    total_cases: int
    high_risk_cases: int
    moderate_risk_cases: int
    low_risk_cases: int
    reviewed_cases: int
    pending_review_cases: int
    average_confidence: float
    disease_distribution: dict[str, int]


class CaseReviewItem(BaseModel):
    case_id: str
    patient_id: str
    patient_email: str
    status: str
    created_at: datetime
    images_count: int
    latest_image_id: str | None = None
    predicted_class: str | None = None
    confidence: float | None = None
    urgency: str | None = None
    recommended_action: str | None = None
    requires_dermatologist_review: bool = False
    top_predictions: list | None = None
    has_doctor_review: bool = False
    doctor_notes: str | None = None
    report_id: str | None = None


class ClinicianCasesResponse(BaseModel):
    total: int
    cases: list[CaseReviewItem]


@router.get("/stats", response_model=ClinicianStatsOut, summary="Clinician dashboard summary metrics")
def get_clinician_stats(db: Session = Depends(get_db), user: User = Depends(require_clinician)):
    cases = db.scalars(
        select(Case)
        .options(
            selectinload(Case.images).selectinload(CaseImage.predictions),
            selectinload(Case.reports),
        )
    ).all()

    total_cases = len(cases)
    high_risk = 0
    mod_risk = 0
    low_risk = 0
    reviewed_count = 0
    conf_sum = 0.0
    conf_count = 0
    disease_dist: dict[str, int] = {}

    for c in cases:
        # Check review status
        has_review = bool(c.reports and any(r.user_notes for r in c.reports))
        if has_review:
            reviewed_count += 1

        # Check latest prediction
        latest_pred = None
        for img in c.images:
            if img.predictions:
                for p in img.predictions:
                    if latest_pred is None or p.created_at > latest_pred.created_at:
                        latest_pred = p

        if latest_pred:
            cls = latest_pred.predicted_class
            disease_dist[cls] = disease_dist.get(cls, 0) + 1
            conf_sum += float(latest_pred.confidence or 0.0)
            conf_count += 1

            triage = latest_pred.risk_triage_json or {}
            urgency = (triage.get("urgency") or "").lower()
            if urgency == "high" or triage.get("requires_dermatologist_review"):
                high_risk += 1
            elif urgency == "moderate":
                mod_risk += 1
            else:
                low_risk += 1
        else:
            low_risk += 1

    pending = (high_risk + mod_risk) - reviewed_count
    if pending < 0:
        pending = 0

    avg_conf = round((conf_sum / conf_count) * 100, 1) if conf_count > 0 else 0.0

    return ClinicianStatsOut(
        total_cases=total_cases,
        high_risk_cases=high_risk,
        moderate_risk_cases=mod_risk,
        low_risk_cases=low_risk,
        reviewed_cases=reviewed_count,
        pending_review_cases=pending,
        average_confidence=avg_conf,
        disease_distribution=disease_dist,
    )


@router.get("/cases", response_model=ClinicianCasesResponse, summary="List clinical review case queue")
def list_clinician_cases(
    urgency: str | None = Query(None, description="Filter by urgency: high, moderate, low, or all"),
    status: str | None = Query(None, description="Filter by case status"),
    reviewed: bool | None = Query(None, description="Filter by review status"),
    search: str | None = Query(None, description="Search by case ID, disease code, or patient email"),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    user: User = Depends(require_clinician),
):
    query = (
        select(Case)
        .options(
            selectinload(Case.images).selectinload(CaseImage.predictions),
            selectinload(Case.reports),
        )
        .order_by(Case.created_at.desc())
    )

    cases = db.scalars(query).all()

    # Pre-fetch users for patient emails
    user_ids = {c.owner_id for c in cases}
    users_map = {u.id: u.email for u in db.scalars(select(User).where(User.id.in_(user_ids))).all()} if user_ids else {}

    items: list[CaseReviewItem] = []
    for c in cases:
        # Determine latest image and prediction
        latest_img = c.images[-1] if c.images else None
        latest_pred = None
        for img in c.images:
            for p in img.predictions:
                if latest_pred is None or p.created_at > latest_pred.created_at:
                    latest_pred = p

        # Review notes from reports
        doc_note = None
        report_id = None
        if c.reports:
            for r in c.reports:
                if r.user_notes:
                    doc_note = r.user_notes
                    report_id = r.id
                    break
            if not report_id and len(c.reports) > 0:
                report_id = c.reports[0].id

        triage = latest_pred.risk_triage_json or {} if latest_pred else {}
        case_urgency = (triage.get("urgency") or ("high" if latest_pred and latest_pred.predicted_class in ("mel", "bcc") else "low")).lower()
        req_review = bool(triage.get("requires_dermatologist_review") or case_urgency in ("high", "moderate"))

        item = CaseReviewItem(
            case_id=c.id,
            patient_id=c.owner_id,
            patient_email=users_map.get(c.owner_id, "unknown@dermai.com"),
            status=c.status,
            created_at=_as_utc(c.created_at),
            images_count=len(c.images),
            latest_image_id=latest_img.id if latest_img else None,
            predicted_class=latest_pred.predicted_class if latest_pred else None,
            confidence=latest_pred.confidence if latest_pred else None,
            urgency=case_urgency,
            recommended_action=triage.get("recommended_action"),
            requires_dermatologist_review=req_review,
            top_predictions=latest_pred.top_n if latest_pred else None,
            has_doctor_review=bool(doc_note),
            doctor_notes=doc_note,
            report_id=report_id,
        )

        # Filters
        if urgency and urgency != "all":
            if item.urgency != urgency.lower():
                continue
        if status and status != "all":
            if item.status != status:
                continue
        if reviewed is not None:
            if item.has_doctor_review != reviewed:
                continue
        if search:
            s = search.strip().lower()
            match_id = s in item.case_id.lower()
            match_email = s in item.patient_email.lower()
            match_disease = item.predicted_class and (s in item.predicted_class.lower())
            if not (match_id or match_email or match_disease):
                continue

        items.append(item)

    total_matched = len(items)
    paginated = items[offset : offset + limit]

    return ClinicianCasesResponse(total=total_matched, cases=paginated)


@router.post("/cases/{case_id}/notes", summary="Add or update clinician review notes and verdict")
def save_clinician_notes(
    case_id: UUID,
    body: ClinicianNoteRequest,
    db: Session = Depends(get_db),
    user: User = Depends(require_clinician),
):
    case = db.get(Case, str(case_id))
    if case is None:
        raise AppError(404, "case_not_found", "No case exists with this ID.")

    formatted_note = f"[{body.verdict.strip()}] {body.notes.strip()}" if body.verdict else body.notes.strip()

    # Find existing report or create one
    existing_report = db.scalar(
        select(CaseReport)
        .where(CaseReport.case_id == case.id)
        .order_by(CaseReport.created_at.desc())
    )

    if existing_report:
        existing_report.user_notes = formatted_note
    else:
        # Find latest prediction if present
        pred = db.scalar(
            select(Prediction)
            .join(CaseImage, Prediction.image_id == CaseImage.id)
            .where(CaseImage.case_id == case.id)
            .order_by(Prediction.created_at.desc())
        )
        pred_class = pred.predicted_class if pred else "unclassified"
        report = CaseReport(
            case_id=case.id,
            user_id=user.id,
            prediction_id=pred.id if pred else None,
            title=f"Clinical Evaluation - {pred_class.upper()}",
            summary_json={
                "primary_condition": pred_class,
                "urgency": pred.risk_triage_json.get("urgency", "moderate") if pred and pred.risk_triage_json else "moderate",
            },
            explanation_json={"plain_language_summary": body.notes},
            precautions_json={"immediate_precautions": ["Follow dermatologist clinical directions."]},
            next_steps_json={"recommended_timeline": "As determined by reviewing clinician."},
            checklist_json={"warning_signs_to_monitor": ["Evolution in lesion border, color, elevation, or ulceration."]},
            user_notes=formatted_note,
            source="clinician_review",
        )
        db.add(report)

    # Record in audit log
    db.add(
        AuditLog(
            user_id=user.id,
            action="clinician_case_review",
            entity_type="case",
            entity_id=case.id,
            detail={"verdict": body.verdict, "notes": body.notes},
        )
    )

    db.commit()
    return {"status": "ok", "message": "Clinician notes and verdict recorded successfully.", "case_id": case.id}
