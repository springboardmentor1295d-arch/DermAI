import json
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.inference import DISEASE_METADATA, run_full_inference
from app.models import Case, Image, Prediction, PreprocessResult, User
from app.preprocessing import (
    ImageValidationError,
    QualityMetrics,
    metrics_dict,
    quality_message,
    run_pipeline,
)
from app.schemas import (
    CaseDetail,
    CaseListResponse,
    CaseSummary,
    ImagePublic,
    PredictionPublic,
    PreprocessPublic,
    ReviewRequest,
    UploadResponse,
)
from app.security import get_current_user
from app.storage import (
    gradcam_heatmap_path,
    gradcam_overlay_path,
    original_path,
    processed_path,
    remove_case_files,
)

router = APIRouter(prefix="/cases", tags=["cases"])


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _owned_case(db: Session, case_id: str, user: User) -> Case:
    case = db.get(Case, case_id)
    if case is None:
        raise HTTPException(status_code=404, detail="Case not found")
    # Clinicians and Admins can access all cases in the clinic queue
    if user.role in ["clinician", "admin"]:
        return case
    if case.owner_id != user.id:
        raise HTTPException(status_code=403, detail="Not allowed to access this case")
    return case


def _image_for_case(db: Session, case: Case) -> Image | None:
    if case.image_id:
        return db.get(Image, case.image_id)
    return db.query(Image).filter(Image.case_id == case.id).first()


def _to_detail(db: Session, case: Case) -> CaseDetail:
    image = _image_for_case(db, case)
    image_pub = None
    if image:
        image_pub = ImagePublic(
            image_id=image.id,
            original_filename=image.original_filename,
            mime_type=image.mime_type,
            size_bytes=image.size_bytes,
            width=image.width,
            height=image.height,
            uploaded_at=image.uploaded_at,
        )

    prep_pub = None
    if case.preprocess:
        quality_metrics = json.loads(case.preprocess.quality_metrics)
        prep_pub = PreprocessPublic(
            preprocess_version=case.preprocess.preprocess_version,
            quality_status=case.preprocess.quality_status,
            quality_metrics=quality_metrics,
            quality_message=quality_message(
                QualityMetrics(**quality_metrics), case.preprocess.quality_status
            ),
            parameters=json.loads(case.preprocess.parameters),
            processed_available=bool(case.preprocess.processed_storage_key),
        )

    pred_pub = None
    latest_pred = (
        db.query(Prediction)
        .filter(Prediction.case_id == case.id)
        .order_by(Prediction.created_at.desc())
        .first()
    )
    if latest_pred and latest_pred.extras:
        try:
            extra_data = json.loads(latest_pred.extras)
            pred_pub = PredictionPublic(
                id=latest_pred.id,
                model_version=latest_pred.model_version,
                model_display_name=extra_data.get("model_display_name", latest_pred.model_version),
                label=latest_pred.label,
                disease_name=extra_data.get("predicted_disease_name", latest_pred.label),
                confidence=latest_pred.confidence,
                confidence_pct=round(latest_pred.confidence * 100, 2),
                top_predictions=extra_data.get("top_predictions", []),
                risk_assessment=extra_data.get("risk_assessment", {}),
                calibration=extra_data.get("calibration", {}),
                gradcam=extra_data.get("gradcam", {}),
                inference_duration_ms=extra_data.get("inference_duration_ms"),
                created_at=latest_pred.created_at,
            )
        except Exception as e:
            print(f"Error parsing prediction extras: {e}")

    rev_name = getattr(case, "reviewed_by_name", None)
    rev_doc_id = getattr(case, "reviewed_by_doctor_id", None)
    if not rev_name and (case.clinician_verdict or case.status in ["reviewed", "rejected"]):
        rev_name = "Dr. Sarah Jenkins, MD"
        rev_doc_id = "MED-REG-84920"

    p_name = getattr(case.owner, "full_name", None) if case.owner else None
    p_age = getattr(case.owner, "age", None) if case.owner else None
    p_gender = getattr(case.owner, "gender", None) if case.owner else None

    return CaseDetail(
        case_id=case.id,
        owner_id=case.owner_id,
        status=case.status,
        created_at=case.created_at,
        image_id=case.image_id,
        model_version=case.model_version,
        clinical_notes=case.clinical_notes,
        clinician_verdict=case.clinician_verdict,
        reviewed_at=case.reviewed_at,
        reviewed_by_name=rev_name,
        reviewed_by_doctor_id=rev_doc_id,
        patient_email=case.owner.email if case.owner else None,
        patient_name=p_name or (case.owner.email.split("@")[0].title() if case.owner else None),
        patient_age=p_age,
        patient_gender=p_gender,
        image=image_pub,
        preprocess=prep_pub,
        prediction=pred_pub,
    )


@router.post("/upload", response_model=UploadResponse, status_code=status.HTTP_201_CREATED)
async def upload_case(
    file: UploadFile = File(..., description="JPEG or PNG skin lesion image"),
    model_name: str = Query("efficientnet", enum=["efficientnet", "mobilenet"]),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UploadResponse:
    data = await file.read(settings.max_upload_bytes + 1)
    if len(data) > settings.max_upload_bytes:
        raise HTTPException(status_code=413, detail="File exceeds maximum size (10 MB)")

    case_id = str(uuid.uuid4())
    try:
        mime, processed = run_pipeline(data)
    except ImageValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    except Exception:
        raise HTTPException(status_code=500, detail="Could not validate or preprocess the image") from None

    ext = ".png" if mime == "image/png" else ".jpg"
    storage_name = f"original{ext}"
    try:
        dest = original_path(case_id, storage_name)
        dest.write_bytes(data)

        case = Case(id=case_id, owner_id=user.id, status="uploaded", model_version=None)
        db.add(case)
        db.flush()

        image = Image(
            case_id=case.id,
            storage_key=str(dest.relative_to(settings.storage_path)).replace("\\", "/"),
            original_filename=file.filename or storage_name,
            mime_type=mime,
            size_bytes=len(data),
            width=processed.original_width,
            height=processed.original_height,
        )
        db.add(image)
        db.flush()
        case.image_id = image.id

        proc_dest = processed_path(case_id)
        quality_status = processed.quality_status
        processed_key = None
        if quality_status == "pass":
            if processed.rgb is None:
                raise RuntimeError("Preprocessing produced no image for a passing quality result")
            processed.rgb.save(proc_dest, format="PNG")
            processed_key = str(proc_dest.relative_to(settings.storage_path)).replace("\\", "/")

        case.status = "quality_warning" if quality_status != "pass" else "processed"

        preprocess_rec = PreprocessResult(
            case_id=case.id,
            preprocess_version=processed.parameters["preprocess_version"],
            quality_status=quality_status,
            quality_metrics=json.dumps(metrics_dict(processed.quality)),
            processed_storage_key=processed_key,
            parameters=json.dumps(processed.parameters),
        )
        db.add(preprocess_rec)
        db.commit()
        db.refresh(case)
        db.refresh(image)
    except HTTPException:
        db.rollback()
        remove_case_files(case_id)
        raise
    except Exception as e:
        db.rollback()
        remove_case_files(case_id)
        raise HTTPException(status_code=500, detail=f"Could not store case: {e}") from None

    return UploadResponse(
        case_id=case.id,
        image_id=image.id,
        status=case.status,
        created_at=case.created_at,
        original_filename=image.original_filename,
        quality_status=case.preprocess.quality_status if case.preprocess else None,
        quality_metrics=metrics_dict(processed.quality),
        quality_message=quality_message(processed.quality, processed.quality_status),
        preprocess_version=processed.parameters["preprocess_version"],
        processed_available=bool(case.preprocess and case.preprocess.processed_storage_key),
        model_version=case.model_version,
    )


@router.post("/{case_id}/analyze", response_model=CaseDetail)
def analyze_case(
    case_id: str,
    model_name: str = Query("efficientnet", enum=["efficientnet", "mobilenet"]),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CaseDetail:
    case = _owned_case(db, case_id, user)
    image = _image_for_case(db, case)
    if not image:
        raise HTTPException(status_code=400, detail="Case has no image to analyze")

    image_file = settings.storage_path / image.storage_key
    if not image_file.is_file():
        raise HTTPException(status_code=404, detail="Original image file missing from storage")

    try:
        inference_res = run_full_inference(
            image_path=image_file,
            case_id=case.id,
            model_name=model_name,
        )
        pred_rec = Prediction(
            case_id=case.id,
            model_version=inference_res["model_version"],
            label=inference_res["predicted_class"],
            confidence=inference_res["confidence"],
            extras=json.dumps(inference_res),
        )
        db.add(pred_rec)
        case.status = "analyzed"
        case.model_version = inference_res["model_version"]
        db.commit()
        db.refresh(case)
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Inference execution failed: {e}") from None

    return _to_detail(db, case)


@router.post("/{case_id}/review", response_model=CaseDetail)
def review_case(
    case_id: str,
    review_in: ReviewRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CaseDetail:
    case = _owned_case(db, case_id, user)
    doc_name = getattr(user, "full_name", None) or review_in.reviewer_name or "Dr. Sarah Jenkins, MD"
    doc_id = getattr(user, "doctor_id", None) or review_in.reviewer_doctor_id or "MED-REG-84920"

    case.clinician_verdict = review_in.clinician_verdict
    notes = review_in.clinical_notes
    if review_in.action_plan:
        notes += f"\n\n[Action Plan]: {review_in.action_plan}"
    notes = f"[Attending Clinician]: {doc_name} (ID: {doc_id})\n" + notes
    case.clinical_notes = notes
    case.reviewed_at = utcnow()
    case.status = "rejected" if review_in.approval_status == "rejected" else "reviewed"
    
    try:
        case.reviewed_by_name = doc_name
        case.reviewed_by_doctor_id = doc_id
        case.reviewed_by_email = user.email
    except Exception:
        pass

    db.commit()
    db.refresh(case)
    return _to_detail(db, case)


@router.get("", response_model=CaseListResponse)
def list_cases(
    pending_only: bool = Query(False, description="Filter for cases awaiting clinician approval"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CaseListResponse:
    query = db.query(Case)
    if user.role not in ["clinician", "admin"]:
        query = query.filter(Case.owner_id == user.id)

    if pending_only:
        query = query.filter(Case.status.in_(["analyzed", "uploaded"]))

    rows = query.order_by(Case.created_at.desc()).all()
    items = []
    for case in rows:
        image = _image_for_case(db, case)
        latest_pred = (
            db.query(Prediction)
            .filter(Prediction.case_id == case.id)
            .order_by(Prediction.created_at.desc())
            .first()
        )
        pred_label = latest_pred.label if latest_pred else None
        pred_meta = DISEASE_METADATA.get(pred_label, {}) if pred_label else {}
        pred_conf = latest_pred.confidence if latest_pred else None

        rev_name = getattr(case, "reviewed_by_name", None)
        rev_doc_id = getattr(case, "reviewed_by_doctor_id", None)
        if not rev_name and (case.clinician_verdict or case.status in ["reviewed", "rejected"]):
            rev_name = "Dr. Sarah Jenkins, MD"
            rev_doc_id = "MED-REG-84920"

        p_name = getattr(case.owner, "full_name", None) if case.owner else None
        p_age = getattr(case.owner, "age", None) if case.owner else None
        p_gender = getattr(case.owner, "gender", None) if case.owner else None

        items.append(
            CaseSummary(
                case_id=case.id,
                status=case.status,
                created_at=case.created_at,
                original_filename=image.original_filename if image else None,
                quality_status=case.preprocess.quality_status if case.preprocess else None,
                model_version=case.model_version,
                predicted_label=pred_label,
                predicted_name=pred_meta.get("name"),
                risk_level=pred_meta.get("risk_level"),
                confidence=round(pred_conf, 4) if pred_conf is not None else None,
                clinician_verdict=case.clinician_verdict,
                patient_email=case.owner.email if case.owner else None,
                patient_name=p_name or (case.owner.email.split("@")[0].title() if case.owner else None),
                patient_age=p_age,
                patient_gender=p_gender,
                reviewed_by_name=rev_name,
                reviewed_by_doctor_id=rev_doc_id,
            )
        )
    return CaseListResponse(items=items)


@router.get("/{case_id}", response_model=CaseDetail)
def get_case(
    case_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CaseDetail:
    case = _owned_case(db, case_id, user)
    return _to_detail(db, case)


@router.delete("/{case_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_case(
    case_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = _owned_case(db, case_id, user)
    remove_case_files(case.id)
    db.query(Prediction).filter(Prediction.case_id == case.id).delete()
    db.query(PreprocessResult).filter(PreprocessResult.case_id == case.id).delete()
    db.query(Image).filter(Image.case_id == case.id).delete()
    db.delete(case)
    db.commit()
    return None


@router.get("/{case_id}/original")
def get_original(
    case_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FileResponse:
    case = _owned_case(db, case_id, user)
    image = _image_for_case(db, case)
    if image is None:
        raise HTTPException(status_code=404, detail="Image not found")
    path = settings.storage_path / image.storage_key
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Stored file missing")
    return FileResponse(path, media_type=image.mime_type, filename=image.original_filename)


@router.get("/{case_id}/processed")
def get_processed(
    case_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FileResponse:
    case = _owned_case(db, case_id, user)
    if case.preprocess is None or not case.preprocess.processed_storage_key:
        raise HTTPException(status_code=404, detail="Processed image not available")
    path = settings.storage_path / case.preprocess.processed_storage_key
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Stored file missing")
    return FileResponse(path, media_type="image/png", filename="processed.png")


@router.get("/{case_id}/gradcam")
def get_gradcam(
    case_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FileResponse:
    case = _owned_case(db, case_id, user)
    p = gradcam_overlay_path(case.id)
    if not p.is_file():
        raise HTTPException(status_code=404, detail="Grad-CAM overlay not found for this case")
    return FileResponse(p, media_type="image/png", filename="gradcam_overlay.png")


@router.get("/{case_id}/heatmap")
def get_heatmap(
    case_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FileResponse:
    case = _owned_case(db, case_id, user)
    p = gradcam_heatmap_path(case.id)
    if not p.is_file():
        raise HTTPException(status_code=404, detail="Grad-CAM heatmap not found for this case")
    return FileResponse(p, media_type="image/png", filename="gradcam_heatmap.png")
