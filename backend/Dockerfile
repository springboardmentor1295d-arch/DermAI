# DermAI Backend API + ML Inference Container
# Build context must be the repository root:
#   docker build -f backend/Dockerfile -t dermai-backend .
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

# Create non-root runtime user
RUN groupadd --system appuser && useradd --system --gid appuser --create-home appuser

WORKDIR /app/backend

# System libraries needed at runtime by OpenCV / PyTorch on Debian slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    libglib2.0-0 \
    libgomp1 \
    && rm -rf /var/lib/apt/lists/*

# Install CPU-only PyTorch and torchvision matching the trained checkpoint version
RUN pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu \
    torch==2.14.1 torchvision==0.29.1

# Install backend + ML inference Python dependencies
COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt "pandas>=2.2"

# Copy only required backend, inference ML package, knowledge base, and selected checkpoint
COPY backend/app /app/backend/app
COPY ml/dermai_ml /app/ml/dermai_ml
COPY knowledge_base /app/knowledge_base
COPY runs/m1_mobilenetv3_class_weighted/best.pt /app/models/best.pt

# Prepare persistent directories for SQLite DB and uploaded images/heatmaps
RUN mkdir -p /app/data /app/storage && chown -R appuser:appuser /app

USER appuser

# Default container-safe paths (overridable via environment variables)
ENV DATABASE_URL="sqlite:////app/data/dermai.db" \
    STORAGE_DIR="/app/storage" \
    DERMAI_CHECKPOINT_PATH="/app/models/best.pt" \
    CORS_ORIGINS="http://localhost:5173,http://127.0.0.1:5173"

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=4)" || exit 1

CMD ["uvicorn", "app.main:create_app", "--factory", "--host", "0.0.0.0", "--port", "8000"]
