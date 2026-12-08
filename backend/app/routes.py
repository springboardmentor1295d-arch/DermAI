"""Health check and case management. Every case endpoint requires a login and checks ownership."""
import logging
from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, File, Query, Request, Response, UploadFile
from fastapi.responses import JSONResponse
from sqlalchemy import select, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, selectinload

from .deps import get_current_user, get_db
from .errors import AppError
from .image_quality import assess_image_quality
from .knowledge_service import get_disease_educational_content
from .models import Case, CaseImage, CaseReport, ModelVersion, Prediction, User, new_id
from .report_service import generate_constrained_report, generate_rule_based_report
from .schemas import (
    AnalysisResponse,
    CaseOut,
    DiseaseKnowledgeOut,
    ErrorResponse,
    ImageOut,
    LLMExplanationOut,
    ModelMetaOut,
    PredictionOut,
    QualityOut,
    ReportChecklist,
    ReportContent,
    ReportExplanation,
    ReportNextSteps,
    ReportOut,
    ReportPrecautions,
    ReportSummary,
    RiskTriageOut,
    SaveReportRequest,
    TopPredictionOut,
    UploadResponse,
)
from .storage import StorageError
from .validation import ALLOWED_CONTENT_TYPES, ImageRejected, sanitize_filename, validate_image_bytes

log = logging.getLogger("dermai")
router = APIRouter()

AUTH_DOCS = {401: {"model": ErrorResponse, "description": "Missing, invalid or expired token."}}
CASE_404 = {404: {"model": ErrorResponse, "description": "No such case (or it belongs to another user)."}}
UPLOAD_DOCS = {
    **AUTH_DOCS, **CASE_404,
    413: {"model": ErrorResponse, "description": "File larger than the allowed size."},
    415: {"model": ErrorResponse, "description": "Unsupported file type."},
    422: {"model": ErrorResponse, "description": "Missing field, empty file, undecodable image, or poor image quality (code poor_image_quality: the body carries the full quality report; ask the user to recapture)."},
    503: {"model": ErrorResponse, "description": "Storage or database unavailable; nothing was saved."},
}


def _as_utc(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)  # SQLite returns naive datetimes


def _image_out(image: CaseImage, storage) -> ImageOut:
    return ImageOut(image_id=image.id, original_filename=image.original_filename,
                    content_type=image.content_type, width=image.width, height=image.height,
                    size_bytes=image.size_bytes, sha256=image.sha256,
                    stored_file_present=storage.exists(image.storage_key), created_at=_as_utc(image.created_at),
                    quality=QualityOut(**image.quality_json) if image.quality_json else None)


def _case_out(case: Case, storage) -> CaseOut:
    return CaseOut(case_id=case.id, status=case.status, created_at=_as_utc(case.created_at),
                   images=[_image_out(i, storage) for i in case.images])


def _prediction_out(pred: Prediction, storage) -> PredictionOut:
    model_meta = ModelMetaOut(
        architecture=pred.model_version.name if pred.model_version else "unknown",
        version=pred.model_version.version if pred.model_version else "unknown",
    )
    triage = RiskTriageOut(**pred.risk_triage_json) if pred.risk_triage_json else None
    top_preds = [TopPredictionOut(**item) for item in pred.top_n] if pred.top_n else []
    has_hm = bool(pred.image and pred.image.heatmap_storage_key and storage.exists(pred.image.heatmap_storage_key))
    
    # Retrieve structured educational content from knowledge base without altering predictions
    edu_raw = get_disease_educational_content(pred.predicted_class)
    edu_out = DiseaseKnowledgeOut.model_validate(edu_raw)

    return PredictionOut(
        prediction_id=pred.id,
        image_id=pred.image_id,
        predicted_class=pred.predicted_class,
        confidence=pred.confidence,
        top_predictions=top_preds,
        all_probabilities=pred.all_probabilities,
        risk_triage=triage,
        quality_label=pred.quality_label,
        model=model_meta,
        has_heatmap=has_hm,
        created_at=_as_utc(pred.created_at),
        educational_content=edu_out,
    )


def _get_owned_case(db: Session, case_id: UUID, user: User) -> Case:
    """Returns the case if owned by user, or if user is a clinician or admin."""
    case = db.get(Case, str(case_id))
    if case is None:
        raise AppError(404, "case_not_found", "No case exists with this ID.")
    role_name = user.role.name if user.role else None
    if role_name not in ("clinician", "admin") and case.owner_id != user.id:
        raise AppError(404, "case_not_found", "No case exists with this ID.")
    return case


@router.get("/health", tags=["system"], summary="Liveness and dependency check")
def health(request: Request):
    db_ok = True
    try:
        with request.app.state.session_factory() as session:
            session.execute(text("SELECT 1"))
    except Exception:  # any failure means "not healthy"; details go to the log, not the client
        log.exception("health check: database unreachable")
        db_ok = False
    storage_ok = request.app.state.storage.is_writable()
    body = {"status": "ok" if (db_ok and storage_ok) else "unavailable",
            "database": "ok" if db_ok else "down", "storage": "ok" if storage_ok else "down"}
    return JSONResponse(status_code=200 if (db_ok and storage_ok) else 503, content=body)


@router.post("/api/v1/cases", status_code=201, response_model=CaseOut, tags=["cases"],
             summary="Create an empty case for the logged-in user", responses={**AUTH_DOCS,
             503: {"model": ErrorResponse, "description": "Database unavailable; nothing was saved."}})
def create_case(request: Request, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    case = Case(owner_id=user.id, status="created")
    db.add(case)
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        log.exception("database failure while creating a case")
        raise AppError(503, "database_unavailable", "The case could not be saved. Nothing was saved.")
    return _case_out(case, request.app.state.storage)


@router.get("/api/v1/cases", response_model=list[CaseOut], tags=["cases"], responses=AUTH_DOCS,
            summary="List the logged-in user's cases, newest first")
def list_cases(request: Request, limit: int = Query(50, ge=1, le=100), offset: int = Query(0, ge=0),
               db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    cases = db.scalars(select(Case).where(Case.owner_id == user.id).options(selectinload(Case.images))
                       .order_by(Case.created_at.desc()).limit(limit).offset(offset)).all()
    return [_case_out(c, request.app.state.storage) for c in cases]


@router.get("/api/v1/cases/{case_id}", response_model=CaseOut, tags=["cases"],
            responses={**AUTH_DOCS, **CASE_404}, summary="Retrieve one of your cases")
def get_case(case_id: UUID, request: Request, db: Session = Depends(get_db),
             user: User = Depends(get_current_user)):
    return _case_out(_get_owned_case(db, case_id, user), request.app.state.storage)


@router.delete("/api/v1/cases/{case_id}", status_code=200, tags=["cases"],
               responses={**AUTH_DOCS, **CASE_404}, summary="Delete one of your cases")
def delete_case(case_id: UUID, request: Request, db: Session = Depends(get_db),
                user: User = Depends(get_current_user)):
    case = db.get(Case, str(case_id))
    if case is None:
        raise AppError(404, "case_not_found", "No case exists with this ID.")
    role_name = user.role.name if user.role else None
    if role_name != "admin" and case.owner_id != user.id:
        raise AppError(404, "case_not_found", "No case exists with this ID.")
    storage = request.app.state.storage
    for img in case.images:
        try:
            if img.storage_key and storage.exists(img.storage_key):
                storage.delete(img.storage_key)
            if img.heatmap_storage_key and storage.exists(img.heatmap_storage_key):
                storage.delete(img.heatmap_storage_key)
        except Exception:
            log.warning("failed to delete file for image %s", img.id)
    db.delete(case)
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        log.exception("database failure while deleting case")
        raise AppError(503, "database_unavailable", "Could not delete the case. Please try again.")
    return JSONResponse(status_code=200, content={"message": "Case deleted successfully"})


@router.post("/api/v1/cases/{case_id}/images", status_code=201, response_model=UploadResponse,
             responses=UPLOAD_DOCS, tags=["cases"], summary="Upload an image to one of your cases")
def upload_case_image(case_id: UUID, request: Request,
                      file: UploadFile = File(..., description="JPEG or PNG image"),
                      db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    settings = request.app.state.settings
    storage = request.app.state.storage
    case = _get_owned_case(db, case_id, user)

    if file.content_type not in ALLOWED_CONTENT_TYPES:
        raise AppError(415, "unsupported_media_type", "Only image/jpeg and image/png uploads are accepted.")
    data = file.file.read(settings.max_upload_bytes + 1)  # read at most limit+1 bytes, never the whole stream
    try:
        image = validate_image_bytes(data, max_bytes=settings.max_upload_bytes,
                                     min_side_px=settings.min_side_px, max_pixels=settings.max_pixels)
    except ImageRejected as exc:
        raise AppError(exc.status_code, exc.code, exc.message)

    # Technical quality check (blur, exposure, resolution). It judges the photo only, never the skin.
    quality = assess_image_quality(image.data, settings.effective_quality())
    if quality.status == "invalid":
        raise AppError(422, "invalid_image", quality.message, details=[quality.to_dict()])
    if quality.status == "poor_quality" and settings.quality_policy == "reject_poor":
        # The recapture workflow: nothing is stored, the client shows the advice and asks for another image.
        raise AppError(422, "poor_image_quality", quality.message, details=[quality.to_dict()])

    image_id = new_id()
    key = f"cases/{case.id}/{image_id}{image.extension}"
    try:
        storage.save(key, image.data)  # the original bytes, unchanged
    except StorageError:
        log.exception("storage failure while saving an image")
        raise AppError(503, "storage_unavailable", "The image could not be stored. Nothing was saved.")

    try:
        row = CaseImage(id=image_id, case_id=case.id, storage_key=key,
                        original_filename=sanitize_filename(file.filename), content_type=image.content_type,
                        size_bytes=image.size_bytes, width=image.width, height=image.height, sha256=image.sha256,
                        quality_status=quality.status, quality_json=quality.to_dict())
        case.images.append(row)
        case.status = "uploaded"
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        storage.delete(key)  # do not leave an orphan file behind
        log.exception("database failure while saving an image record")
        raise AppError(503, "database_unavailable", "The image record could not be saved. Nothing was saved.")

    message = "Image stored. No analysis has been run."
    if quality.status != "good_quality":
        message += " " + quality.message
    return UploadResponse(case_id=case.id, case_status=case.status, image=_image_out(row, storage), message=message,
                          recapture_recommended=quality.recapture_recommended)


@router.post("/api/v1/images/quality-check", response_model=QualityOut, tags=["image quality"],
             responses={**AUTH_DOCS, 422: UPLOAD_DOCS[422]},
             summary="Assess the technical quality of an image BEFORE uploading it (nothing is stored)")
def quality_check(request: Request, file: UploadFile = File(..., description="JPEG or PNG image"),
                  user: User = Depends(get_current_user)):
    """Step 'Quality Check' of the capture workflow (Camera -> Quality Check -> User Confirmation -> Upload).
    Always answers 200 with a status; an unusable file is reported as `invalid`, not as an HTTP error."""
    settings = request.app.state.settings
    data = file.file.read(settings.max_upload_bytes + 1)
    return QualityOut(**assess_image_quality(data, settings.effective_quality()).to_dict())


@router.get("/api/v1/cases/{case_id}/images/{image_id}/content", tags=["cases"],
            responses={200: {"description": "The original image bytes.",
                             "content": {"image/jpeg": {}, "image/png": {}}},
                       **AUTH_DOCS, **CASE_404},
            summary="Download the original image of one of your cases")
def get_image_content(case_id: UUID, image_id: UUID, request: Request, db: Session = Depends(get_db),
                      user: User = Depends(get_current_user)):
    case = _get_owned_case(db, case_id, user)
    image = next((i for i in case.images if i.id == str(image_id)), None)
    if image is None:
        raise AppError(404, "image_not_found", "No image exists with this ID in this case.")
    try:
        data = request.app.state.storage.read(image.storage_key)
    except StorageError:
        log.error("stored file missing for image %s", image.id)
        raise AppError(500, "stored_file_missing", "The image record exists but its file could not be read.")
    return Response(content=data, media_type=image.content_type, headers={"Cache-Control": "private, no-store"})


@router.post("/api/v1/cases/{case_id}/images/{image_id}/analyze", response_model=AnalysisResponse,
             tags=["analysis"], responses={**AUTH_DOCS, **CASE_404,
             422: {"model": ErrorResponse, "description": "Invalid image data for model analysis."},
             503: {"model": ErrorResponse, "description": "AI model or storage unavailable."}},
             summary="Run deep learning disease classification and Grad-CAM explainability")
def analyze_case_image(case_id: UUID, image_id: UUID, request: Request,
                       top_n: int = Query(3, ge=1, le=6),
                       db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    case = _get_owned_case(db, case_id, user)
    image = next((i for i in case.images if i.id == str(image_id)), None)
    if image is None:
        raise AppError(404, "image_not_found", "No image exists with this ID in this case.")

    # Image quality check: fail-closed safety rule
    if image.quality_status == "invalid" or (image.quality_json and not image.quality_json.get("analysis_allowed", True)):
        raise AppError(422, "invalid_image", "Technical image quality validation failed. Disease analysis cannot be run on invalid images.")

    storage = request.app.state.storage
    inference_svc = request.app.state.inference_service

    try:
        data = storage.read(image.storage_key)
    except StorageError:
        log.error("stored image file missing for image %s", image.id)
        raise AppError(500, "stored_file_missing", "The image file could not be read from storage.")

    pred_dict, heatmap_bytes = inference_svc.analyze(data, top_n=top_n)

    # Save heatmap overlay if generated
    heatmap_key = None
    if heatmap_bytes:
        heatmap_key = f"cases/{case.id}/{image.id}_heatmap.png"
        try:
            storage.save(heatmap_key, heatmap_bytes)
            image.heatmap_storage_key = heatmap_key
        except StorageError:
            log.warning("could not save heatmap for image %s", image.id)

    # Get or create ModelVersion
    mv_name = pred_dict["model"]["architecture"]
    mv_ver = pred_dict["model"]["version"]
    model_ver = db.scalar(select(ModelVersion).where(ModelVersion.name == mv_name, ModelVersion.version == mv_ver))
    if model_ver is None:
        model_ver = ModelVersion(
            name=mv_name,
            version=mv_ver,
            framework="PyTorch",
            training_dataset="PAD-UFES-20 (pad_split_v1)",
            is_active=True
        )
        db.add(model_ver)
        db.flush()

    pred_row = Prediction(
        image_id=image.id,
        model_version_id=model_ver.id,
        predicted_class=pred_dict["predicted_class"],
        confidence=pred_dict["confidence"],
        top_n=pred_dict["top_predictions"],
        all_probabilities=pred_dict["all_probabilities"],
        quality_label=image.quality_status,
        risk_category=pred_dict["risk_triage"]["tier"],
        risk_triage_json=pred_dict["risk_triage"],
    )
    db.add(pred_row)
    case.status = "completed"

    try:
        db.commit()
        db.refresh(pred_row)
    except SQLAlchemyError:
        db.rollback()
        log.exception("database failure saving prediction")
        raise AppError(503, "database_unavailable", "Failed to save prediction to database.")

    pred_row.image = image
    pred_row.model_version = model_ver

    return AnalysisResponse(
        case_id=case.id,
        case_status=case.status,
        image_id=image.id,
        prediction=_prediction_out(pred_row, storage),
        heatmap_url=f"/api/v1/cases/{case.id}/images/{image.id}/heatmap" if heatmap_key else None,
        message="AI analysis and Grad-CAM explainability completed successfully."
    )


@router.get("/api/v1/cases/{case_id}/images/{image_id}/heatmap", tags=["analysis"],
            responses={200: {"description": "Grad-CAM heatmap overlay image.",
                             "content": {"image/png": {}}},
                       **AUTH_DOCS, **CASE_404},
            summary="Download Grad-CAM heatmap overlay image")
def get_image_heatmap(case_id: UUID, image_id: UUID, request: Request,
                      db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    case = _get_owned_case(db, case_id, user)
    image = next((i for i in case.images if i.id == str(image_id)), None)
    if image is None:
        raise AppError(404, "image_not_found", "No image exists with this ID in this case.")
    if not image.heatmap_storage_key or not request.app.state.storage.exists(image.heatmap_storage_key):
        raise AppError(404, "heatmap_not_found", "No heatmap has been generated for this image yet.")
    try:
        data = request.app.state.storage.read(image.heatmap_storage_key)
    except StorageError:
        raise AppError(500, "stored_file_missing", "The heatmap file could not be read.")
    return Response(content=data, media_type="image/png", headers={"Cache-Control": "private, no-store"})


@router.get("/api/v1/cases/{case_id}/predictions", response_model=list[PredictionOut], tags=["analysis"],
            responses={**AUTH_DOCS, **CASE_404}, summary="List prediction history for this case")
def list_case_predictions(case_id: UUID, request: Request,
                          db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    case = _get_owned_case(db, case_id, user)
    predictions = db.scalars(
        select(Prediction)
        .join(CaseImage, Prediction.image_id == CaseImage.id)
        .where(CaseImage.case_id == case.id)
        .options(selectinload(Prediction.model_version), selectinload(Prediction.image))
        .order_by(Prediction.created_at.desc())
    ).all()
    storage = request.app.state.storage
    return [_prediction_out(p, storage) for p in predictions]


# ============================================================================
# AI-Powered Report Generation & Saved Reports Endpoints
# ============================================================================

def _report_out(report: CaseReport) -> ReportOut:
    edu_out = None
    if getattr(report, "educational_content_json", None):
        try:
            edu_out = DiseaseKnowledgeOut.model_validate(report.educational_content_json)
        except Exception:
            edu_out = None
    if edu_out is None and report.summary_json:
        p_code = report.summary_json.get("primary_condition_code") or "UNKNOWN"
        edu_raw = get_disease_educational_content(p_code)
        edu_out = DiseaseKnowledgeOut.model_validate(edu_raw)

    llm_out = None
    if getattr(report, "llm_explanation_json", None):
        try:
            llm_out = LLMExplanationOut.model_validate(report.llm_explanation_json)
        except Exception:
            llm_out = None

    return ReportOut(
        id=report.id,
        case_id=report.case_id,
        user_id=report.user_id,
        prediction_id=report.prediction_id,
        title=report.title,
        summary=ReportSummary(**report.summary_json),
        explanation=ReportExplanation(**report.explanation_json),
        precautions=ReportPrecautions(**report.precautions_json),
        next_steps=ReportNextSteps(**report.next_steps_json),
        checklist=ReportChecklist(**report.checklist_json),
        educational_content=edu_out,
        llm_explanation=llm_out,
        user_notes=report.user_notes,
        source=report.source,
        created_at=_as_utc(report.created_at),
    )


@router.post("/api/v1/cases/{case_id}/reports/generate", response_model=ReportContent, tags=["reports"],
             responses={**AUTH_DOCS, **CASE_404,
                        400: {"model": ErrorResponse, "description": "No prediction available to generate report."}},
             summary="Generate a structured AI report using ML predictions and approved medical knowledge")
def generate_case_report(case_id: UUID, request: Request,
                         prediction_id: UUID | None = Query(None, description="Optional prediction ID to format"),
                         db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    case = _get_owned_case(db, case_id, user)

    # Find the target prediction
    pred_query = (
        select(Prediction)
        .join(CaseImage, Prediction.image_id == CaseImage.id)
        .where(CaseImage.case_id == case.id)
    )
    if prediction_id:
        pred_query = pred_query.where(Prediction.id == str(prediction_id))
    else:
        pred_query = pred_query.order_by(Prediction.created_at.desc())

    prediction = db.scalar(pred_query)
    if prediction is None:
        raise AppError(400, "no_prediction_found", "Cannot generate report: No ML analysis has been run on this case yet.")

    pred_dict = {
        "prediction_id": prediction.id,
        "predicted_class": prediction.predicted_class,
        "confidence": prediction.confidence,
        "top_predictions": prediction.top_n or [],
        "risk_triage": prediction.risk_triage_json or {},
    }

    scan_date_str = _as_utc(prediction.created_at).strftime("%b %d, %Y • %I:%M %p UTC")

    # Generate structured report with safe fallback
    return generate_constrained_report(
        case_id=str(case.id),
        prediction_dict=pred_dict,
        scan_date_str=scan_date_str,
        llm_client=getattr(request.app.state, "explanation_service", None),
    )


@router.post("/api/v1/cases/{case_id}/reports", response_model=ReportOut, status_code=201, tags=["reports"],
             responses={**AUTH_DOCS, **CASE_404}, summary="Save a structured report for a case")
def save_case_report(case_id: UUID, body: SaveReportRequest, request: Request,
                     db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    case = _get_owned_case(db, case_id, user)

    title = body.title or f"DermAI Report - {body.summary.primary_condition}"
    edu_json = body.educational_content.model_dump() if body.educational_content else None
    llm_json = body.llm_explanation.model_dump() if body.llm_explanation else None
    report = CaseReport(
        case_id=case.id,
        user_id=user.id,
        prediction_id=body.prediction_id,
        title=title,
        summary_json=body.summary.model_dump(),
        explanation_json=body.explanation.model_dump(),
        precautions_json=body.precautions.model_dump(),
        next_steps_json=body.next_steps.model_dump(),
        checklist_json=body.checklist.model_dump(),
        educational_content_json=edu_json,
        llm_explanation_json=llm_json,
        user_notes=body.user_notes,
        source=body.source,
    )
    db.add(report)
    try:
        db.commit()
        db.refresh(report)
    except SQLAlchemyError:
        db.rollback()
        log.exception("database failure while saving report")
        raise AppError(503, "database_unavailable", "Failed to save the report to the database.")

    return _report_out(report)


@router.get("/api/v1/cases/{case_id}/reports", response_model=list[ReportOut], tags=["reports"],
            responses={**AUTH_DOCS, **CASE_404}, summary="List all saved reports for a specific case")
def list_case_reports(case_id: UUID, request: Request,
                      db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    case = _get_owned_case(db, case_id, user)
    reports = db.scalars(
        select(CaseReport)
        .where(CaseReport.case_id == case.id)
        .order_by(CaseReport.created_at.desc())
    ).all()
    return [_report_out(r) for r in reports]


@router.get("/api/v1/reports", response_model=list[ReportOut], tags=["reports"],
            responses=AUTH_DOCS, summary="List all saved reports for the logged-in user")
def list_user_reports(limit: int = Query(50, ge=1, le=100), offset: int = Query(0, ge=0),
                      db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    reports = db.scalars(
        select(CaseReport)
        .where(CaseReport.user_id == user.id)
        .order_by(CaseReport.created_at.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    return [_report_out(r) for r in reports]


@router.get("/api/v1/reports/{report_id}", response_model=ReportOut, tags=["reports"],
            responses={**AUTH_DOCS, 404: {"model": ErrorResponse, "description": "Report not found."}},
            summary="Retrieve a specific saved report by ID")
def get_report(report_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    report = db.scalar(
        select(CaseReport)
        .where(CaseReport.id == str(report_id), CaseReport.user_id == user.id)
    )
    if report is None:
        raise AppError(404, "report_not_found", "No saved report exists with this ID.")
    return _report_out(report)


@router.delete("/api/v1/reports/{report_id}", status_code=200, tags=["reports"],
               responses={**AUTH_DOCS, 404: {"model": ErrorResponse, "description": "Report not found."}},
               summary="Delete a saved report")
def delete_report(report_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    report = db.scalar(
        select(CaseReport)
        .where(CaseReport.id == str(report_id), CaseReport.user_id == user.id)
    )
    if report is None:
        raise AppError(404, "report_not_found", "No saved report exists with this ID.")
    db.delete(report)
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise AppError(503, "database_unavailable", "Could not delete report.")
    return JSONResponse(status_code=200, content={"message": "Report deleted successfully"})


