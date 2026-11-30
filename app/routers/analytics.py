import json
import sys
from pathlib import Path
from typing import Any, Dict, List

ROOT = Path(__file__).resolve().parent.parent.parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from fastapi import APIRouter, Depends
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Case, Prediction, PreprocessResult, User
from app.security import get_current_user
from src.data_loader import ROOT

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/dashboard")
def get_dashboard_stats(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Retrieve overall clinical decision support system statistics."""
    case_query = db.query(Case)
    if user.role not in ["clinician", "admin"]:
        case_query = case_query.filter(Case.owner_id == user.id)

    total_cases = case_query.count()
    analyzed_cases = case_query.filter(Case.status.in_(["analyzed", "reviewed", "rejected"])).count()
    reviewed_cases = case_query.filter(Case.status.in_(["reviewed", "rejected"])).count()
    pending_approval = case_query.filter(Case.status == "analyzed").count()
    warning_cases = case_query.filter(Case.status == "quality_warning").count()

    # Class distribution
    pred_query = db.query(Prediction.label).join(Case, Case.id == Prediction.case_id)
    if user.role not in ["clinician", "admin"]:
        pred_query = pred_query.filter(Case.owner_id == user.id)
    preds = pred_query.all()

    distribution = {}
    for (label,) in preds:
        distribution[label] = distribution.get(label, 0) + 1

    return {
        "total_cases": total_cases,
        "analyzed_cases": analyzed_cases,
        "reviewed_cases": reviewed_cases,
        "pending_approval": pending_approval,
        "warning_cases": warning_cases,
        "quality_pass_rate": (
            round((total_cases - warning_cases) / total_cases * 100, 1)
            if total_cases > 0
            else 100.0
        ),
        "disease_distribution": distribution,
        "active_baseline_model": "EfficientNet-B0 (Calibrated)",
        "dataset_name": "PAD-UFES-20",
        "user_role": user.role,
    }


@router.get("/models")
def get_model_evaluation_metrics(
    user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    """Return model comparison, evaluation reports, and lesion localization feasibility audit."""
    summary_path = ROOT / "results" / "metrics" / "model_comparison_summary.json"
    mobilenet_path = ROOT / "results" / "metrics" / "mobilenet_metrics.json"
    efficientnet_path = ROOT / "results" / "metrics" / "efficientnet_metrics.json"

    summary_data = {}
    if summary_path.is_file():
        summary_data = json.loads(summary_path.read_text(encoding="utf-8"))

    mobilenet_data = {}
    if mobilenet_path.is_file():
        mobilenet_data = json.loads(mobilenet_path.read_text(encoding="utf-8"))

    efficientnet_data = {}
    if efficientnet_path.is_file():
        efficientnet_data = json.loads(efficientnet_path.read_text(encoding="utf-8"))

    return {
        "summary": summary_data,
        "mobilenet": mobilenet_data,
        "efficientnet": efficientnet_data,
        "selection_rationale": (
            "EfficientNet-B0 is deployed as the active production classifier with Post-Hoc Temperature Scaling (T=1.35), "
            "delivering an empirical calibrated Expected Calibration Error (ECE of 4.39%) and robust feature representation for clinical triage. "
            "MobileNetV3-Large is also maintained for lightweight mobile and edge inference."
        ),
        "lesion_localization_feasibility": {
            "status": "Feasibility Assessed",
            "annotation_audit": (
                "The PAD-UFES-20 dataset provides patient clinical metadata and categorical diagnostic labels (BCC, ACK, NEV, SEK, SCC, MEL). "
                "It does NOT contain ground truth bounding boxes or pixel-level segmentation masks."
            ),
            "adopted_solution": (
                "Implemented Grad-CAM (Gradient-weighted Class Activation Mapping) on convolutional layer features[-1]. "
                "This highlights the exact discriminatory image regions influencing the CNN prediction without fabricating ground truth segmentation masks."
            ),
        },
        "risk_analysis_feasibility": {
            "status": "Completed - Risk Categorization with Limitations",
            "findings": (
                "PAD-UFES-20 contains disease diagnostic classes, but lacks tumor thickness (Breslow depth), Clark level, "
                "AJCC staging, or histological severity grades. Therefore, arbitrary numerical severity scores are avoided. "
                "Instead, we provide dermatological risk categorization (High: MEL, Moderate: BCC/SCC, Low: ACK, Benign: NEV/SEK) "
                "accompanied by explicit medical decision-support limitations."
            ),
        },
    }


@router.get("/graph/{graph_name}")
def get_evaluation_graph(
    graph_name: str,
    user: User = Depends(get_current_user),
) -> FileResponse:
    """Serve evaluation charts and confusion matrices."""
    safe_name = Path(graph_name).name
    p = ROOT / "results" / "graphs" / safe_name
    if not p.is_file():
        p = ROOT / "results" / "graphs" / f"{safe_name}.png"
    if not p.is_file():
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Graph not found")
    return FileResponse(p, media_type="image/png")


@router.get("/samples")
def get_curated_sample_images(
    user: User = Depends(get_current_user),
) -> List[Dict[str, Any]]:
    """Return a curated list of representative dataset images for 1-click test analysis."""
    samples = [
        {
            "id": "sample-1",
            "img_id": "PAT_46_881_939.png",
            "ground_truth": "ACK",
            "ground_truth_name": "Actinic Keratosis",
            "folder": "imgs_part_1",
            "preview_url": "/analytics/sample-image/imgs_part_1/PAT_46_881_939.png",
        },
        {
            "id": "sample-2",
            "img_id": "PAT_10_18_830.png",
            "ground_truth": "SCC",
            "ground_truth_name": "Squamous Cell Carcinoma",
            "folder": "imgs_part_1",
            "preview_url": "/analytics/sample-image/imgs_part_1/PAT_10_18_830.png",
        },
        {
            "id": "sample-3",
            "img_id": "PAT_100_154_521.png",
            "ground_truth": "BCC",
            "ground_truth_name": "Basal Cell Carcinoma",
            "folder": "imgs_part_1",
            "preview_url": "/analytics/sample-image/imgs_part_1/PAT_100_154_521.png",
        },
        {
            "id": "sample-4",
            "img_id": "PAT_101_156_571.png",
            "ground_truth": "NEV",
            "ground_truth_name": "Melanocytic Nevus",
            "folder": "imgs_part_1",
            "preview_url": "/analytics/sample-image/imgs_part_1/PAT_101_156_571.png",
        },
        {
            "id": "sample-5",
            "img_id": "PAT_102_157_259.png",
            "ground_truth": "SEK",
            "ground_truth_name": "Seborrheic Keratosis",
            "folder": "imgs_part_1",
            "preview_url": "/analytics/sample-image/imgs_part_1/PAT_102_157_259.png",
        },
    ]
    return samples


@router.get("/sample-image/{folder}/{img_id}")
def get_sample_image_file(
    folder: str,
    img_id: str,
) -> FileResponse:
    safe_folder = Path(folder).name
    safe_img_id = Path(img_id).name
    p = ROOT / safe_folder / safe_img_id
    if not p.is_file():
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Sample image not found")
    return FileResponse(p, media_type="image/png")
