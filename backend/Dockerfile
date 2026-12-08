FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app/backend

COPY backend/requirements.txt ./requirements.txt
COPY backend/requirements-docker.txt ./requirements-docker.txt
RUN python -m pip install --no-cache-dir --upgrade pip \
    && python -m pip install --no-cache-dir -r requirements.txt -r requirements-docker.txt

COPY backend/app ./app
COPY backend/schema.sql ./schema.sql
COPY backend/models ./models

ENV DERMAI_ENV=production \
    DERMAI_STORAGE_DIR=/var/lib/dermai

EXPOSE 8000
CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1", "--root-path", "/api"]
