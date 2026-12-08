"""Administrator endpoints.

Provides platform health, user management, system activity metrics,
model versioning information, and prediction statistics.
"""
import logging
import os
from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session, selectinload

from .deps import get_db, require_role
from .errors import AppError
from .models import ROLE_NAMES, AuditLog, Case, CaseImage, ModelVersion, Prediction, Role, User

log = logging.getLogger("dermai")
router = APIRouter(prefix="/api/v1/admin", tags=["admin"])

require_admin = require_role("admin")


def _as_utc(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


class HealthDetails(BaseModel):
    status: str
    database: str
    storage: str


class UsersMetric(BaseModel):
    total: int
    active: int
    by_role: dict[str, int]


class CasesMetric(BaseModel):
    total: int
    by_status: dict[str, int]


class PredictionsMetric(BaseModel):
    total: int
    average_confidence: float
    disease_distribution: dict[str, int]
    risk_distribution: dict[str, int]


class ModelMetric(BaseModel):
    name: str
    version: str
    checkpoint_present: bool
    input_resolution: str


class AdminStatsOut(BaseModel):
    health: HealthDetails
    users: UsersMetric
    cases: CasesMetric
    predictions: PredictionsMetric
    model: ModelMetric


class AdminUserItem(BaseModel):
    id: str
    email: str
    role: str
    is_active: bool
    created_at: datetime
    last_login_at: datetime | None = None
    cases_count: int


class AdminUsersResponse(BaseModel):
    total: int
    users: list[AdminUserItem]


class UpdateRoleRequest(BaseModel):
    role: str = Field(..., description="Role name to assign: patient, clinician, researcher, ml_engineer, or admin")


class UpdateStatusRequest(BaseModel):
    is_active: bool = Field(..., description="Active or suspended status")


@router.get("/stats", response_model=AdminStatsOut, summary="Administrator platform overview metrics")
def get_admin_stats(request: Request, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    # 1. Health
    db_ok = True
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_ok = False
    storage_ok = request.app.state.storage.is_writable()
    health_status = "ok" if (db_ok and storage_ok) else "degraded"

    # 2. Users
    all_users = db.scalars(select(User).options(selectinload(User.role))).all()
    total_users = len(all_users)
    active_users = sum(1 for u in all_users if u.is_active)
    by_role: dict[str, int] = {}
    for u in all_users:
        r_name = u.role.name if u.role else "unknown"
        by_role[r_name] = by_role.get(r_name, 0) + 1

    # 3. Cases
    all_cases = db.scalars(select(Case)).all()
    total_cases = len(all_cases)
    by_status: dict[str, int] = {}
    for c in all_cases:
        by_status[c.status] = by_status.get(c.status, 0) + 1

    # 4. Predictions & Quality
    all_preds = db.scalars(select(Prediction)).all()
    total_preds = len(all_preds)
    pred_conf_sum = 0.0
    disease_dist: dict[str, int] = {}
    risk_dist: dict[str, int] = {}

    for p in all_preds:
        pred_conf_sum += float(p.confidence or 0.0)
        cls = p.predicted_class
        disease_dist[cls] = disease_dist.get(cls, 0) + 1

        triage = p.risk_triage_json or {}
        urg = (triage.get("urgency") or ("high" if cls in ("mel", "bcc") else "low")).lower()
        risk_dist[urg] = risk_dist.get(urg, 0) + 1

    avg_conf = round((pred_conf_sum / total_preds) * 100, 1) if total_preds > 0 else 0.0

    # 5. Model details
    ckpt_path = getattr(request.app.state.settings, "checkpoint_path", "")
    ckpt_exists = os.path.exists(ckpt_path) if ckpt_path else False

    active_model = db.scalar(select(ModelVersion).where(ModelVersion.is_active == True))
    model_name = active_model.name if active_model else "MobileNetV3-Large (Clinical Screening)"
    model_ver = active_model.version if active_model else "v1.0.0"

    return AdminStatsOut(
        health=HealthDetails(
            status=health_status,
            database="ok" if db_ok else "down",
            storage="ok" if storage_ok else "down",
        ),
        users=UsersMetric(total=total_users, active=active_users, by_role=by_role),
        cases=CasesMetric(total=total_cases, by_status=by_status),
        predictions=PredictionsMetric(
            total=total_preds,
            average_confidence=avg_conf,
            disease_distribution=disease_dist,
            risk_distribution=risk_dist,
        ),
        model=ModelMetric(
            name=model_name,
            version=model_ver,
            checkpoint_present=ckpt_exists,
            input_resolution="224x224 RGB",
        ),
    )


@router.get("/users", response_model=AdminUsersResponse, summary="List and manage registered users")
def list_admin_users(
    search: str | None = Query(None, description="Search by email address"),
    role: str | None = Query(None, description="Filter by role name"),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    users = db.scalars(
        select(User).options(selectinload(User.role)).order_by(User.created_at.desc())
    ).all()

    # Case count per user
    case_counts_query = db.execute(select(Case.owner_id, func.count(Case.id)).group_by(Case.owner_id)).all()
    counts_map = {row[0]: row[1] for row in case_counts_query}

    items: list[AdminUserItem] = []
    for u in users:
        u_role = u.role.name if u.role else "patient"
        if role and role != "all" and u_role != role:
            continue
        if search:
            s = search.strip().lower()
            if s not in u.email.lower() and s not in u.id.lower():
                continue

        items.append(
            AdminUserItem(
                id=u.id,
                email=u.email,
                role=u_role,
                is_active=u.is_active,
                created_at=_as_utc(u.created_at),
                last_login_at=_as_utc(u.last_login_at) if u.last_login_at else None,
                cases_count=counts_map.get(u.id, 0),
            )
        )

    total_matched = len(items)
    paginated = items[offset : offset + limit]
    return AdminUsersResponse(total=total_matched, users=paginated)


@router.patch("/users/{user_id}/role", summary="Assign an SRS role to a user")
def update_user_role(
    user_id: str,
    body: UpdateRoleRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    target_role_name = body.role.strip().lower()
    if target_role_name not in ROLE_NAMES:
        raise AppError(400, "invalid_role", f"Role must be one of: {', '.join(ROLE_NAMES)}")

    user = db.get(User, user_id)
    if user is None:
        raise AppError(404, "user_not_found", "No user exists with this ID.")

    role_row = db.scalar(select(Role).where(Role.name == target_role_name))
    if role_row is None:
        raise AppError(500, "role_missing", f"Role '{target_role_name}' is not configured in database.")

    old_role_id = user.role_id
    user.role_id = role_row.id

    db.add(
        AuditLog(
            user_id=admin.id,
            action="admin_change_user_role",
            entity_type="user",
            entity_id=user.id,
            detail={"previous_role_id": old_role_id, "new_role": target_role_name},
        )
    )
    db.commit()

    return {"status": "ok", "message": f"User role updated to '{target_role_name}' successfully.", "user_id": user.id, "new_role": target_role_name}


@router.patch("/users/{user_id}/status", summary="Activate or deactivate a user account")
def update_user_status(
    user_id: str,
    body: UpdateStatusRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    user = db.get(User, user_id)
    if user is None:
        raise AppError(404, "user_not_found", "No user exists with this ID.")

    user.is_active = body.is_active

    db.add(
        AuditLog(
            user_id=admin.id,
            action="admin_change_user_status",
            entity_type="user",
            entity_id=user.id,
            detail={"is_active": body.is_active},
        )
    )
    db.commit()

    return {"status": "ok", "message": f"User status set to {'active' if body.is_active else 'suspended'}.", "user_id": user.id, "is_active": user.is_active}
