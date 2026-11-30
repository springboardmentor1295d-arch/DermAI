from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    role: Optional[str] = "user"
    full_name: Optional[str] = None
    age: Optional[int] = None
    gender: Optional[str] = None
    doctor_id: Optional[str] = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str
    doctor_id: Optional[str] = None


class DemoLoginRequest(BaseModel):
    role: str = "clinician"
    doctor_id: Optional[str] = None
    full_name: Optional[str] = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str = "user"
    email: str = ""
    full_name: Optional[str] = None
    age: Optional[int] = None
    gender: Optional[str] = None
    doctor_id: Optional[str] = None


class UserPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    email: str
    role: str
    full_name: Optional[str] = None
    age: Optional[int] = None
    gender: Optional[str] = None
    doctor_id: Optional[str] = None


class HealthResponse(BaseModel):
    status: str


class UploadResponse(BaseModel):
    case_id: str
    image_id: str
    status: str
    created_at: datetime
    original_filename: str
    quality_status: str | None
    quality_metrics: dict
    quality_message: str
    preprocess_version: str
    processed_available: bool
    model_version: str | None = None


class ImagePublic(BaseModel):
    image_id: str
    original_filename: str
    mime_type: str
    size_bytes: int
    width: int
    height: int
    uploaded_at: datetime


class PreprocessPublic(BaseModel):
    preprocess_version: str
    quality_status: str
    quality_metrics: dict
    quality_message: str
    parameters: dict
    processed_available: bool


class PredictionPublic(BaseModel):
    id: str
    model_version: str
    model_display_name: str
    label: str
    disease_name: str
    confidence: float
    confidence_pct: float
    top_predictions: List[Dict[str, Any]]
    risk_assessment: Dict[str, Any]
    calibration: Dict[str, Any]
    gradcam: Dict[str, Any]
    inference_duration_ms: Optional[float] = None
    created_at: datetime


class ReviewRequest(BaseModel):
    clinician_verdict: str
    clinical_notes: str
    action_plan: Optional[str] = None
    approval_status: Optional[str] = "reviewed"  # "reviewed" (approved) or "rejected" (overruled/not approved)
    reviewer_name: Optional[str] = None
    reviewer_doctor_id: Optional[str] = None


class CaseSummary(BaseModel):
    case_id: str
    status: str
    created_at: datetime
    original_filename: str | None
    quality_status: str | None
    model_version: str | None = None
    predicted_label: str | None = None
    predicted_name: str | None = None
    risk_level: str | None = None
    confidence: float | None = None
    clinician_verdict: str | None = None
    patient_email: str | None = None
    patient_name: str | None = None
    patient_age: int | None = None
    patient_gender: str | None = None
    reviewed_by_name: str | None = None
    reviewed_by_doctor_id: str | None = None


class CaseListResponse(BaseModel):
    items: List[CaseSummary]


class CaseDetail(BaseModel):
    case_id: str
    owner_id: str
    status: str
    created_at: datetime
    image_id: str | None
    model_version: str | None
    clinical_notes: str | None = None
    clinician_verdict: str | None = None
    reviewed_at: datetime | None = None
    reviewed_by_name: str | None = None
    reviewed_by_doctor_id: str | None = None
    patient_email: str | None = None
    patient_name: str | None = None
    patient_age: int | None = None
    patient_gender: str | None = None
    image: ImagePublic | None
    preprocess: PreprocessPublic | None
    prediction: PredictionPublic | None = None
