import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import Base, auto_migrate, engine
from app.routers import analytics, auth, cases, health
from app.storage import ensure_storage

Base.metadata.create_all(bind=engine)
auto_migrate()
ensure_storage()

app = FastAPI(
    title="DermAI Clinical Decision-Support API",
    version="1.0.0",
    description="Skin lesion image quality assessment, deep learning classification (MobileNetV3 / EfficientNet-B0), Grad-CAM explainability, and clinician review workflow.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(auth.router)
app.include_router(cases.router)
app.include_router(analytics.router)
