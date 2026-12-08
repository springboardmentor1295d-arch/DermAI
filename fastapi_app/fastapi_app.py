
import os
import json
import logging
from pathlib import Path
from uuid import uuid4
from datetime import datetime, timezone

import numpy as np
import tensorflow as tf
from dotenv import load_dotenv
from pymongo import MongoClient
from pymongo.errors import PyMongoError
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, UnidentifiedImageError


# --------------------------------------------------
# 1. Logging and project configuration
# --------------------------------------------------

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)

logger = logging.getLogger("dermai")

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

UPLOAD_DIR = BASE_DIR / "outputs" / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

MODEL_PATH = BASE_DIR / "outputs" / "dermai_model.keras"
CLASS_NAMES_PATH = BASE_DIR / "outputs" / "dermai_class_names.json"

MONGODB_URI = os.getenv("MONGODB_URI")
MONGODB_DATABASE = os.getenv("MONGODB_DATABASE", "dermai_db")

IMAGE_SIZE = (224, 224)
MAX_UPLOAD_BYTES = 10 * 1024 * 1024
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
MODEL_VERSION = "dermai_model.keras"


# --------------------------------------------------
# 2. MongoDB connection
# --------------------------------------------------

client = None
db = None
cases_collection = None
predictions_collection = None
users_collection = None

if MONGODB_URI:
    try:
        client = MongoClient(
            MONGODB_URI,
            serverSelectionTimeoutMS=10000,
        )

        db = client[MONGODB_DATABASE]
        cases_collection = db["cases"]
        predictions_collection = db["predictions"]
        users_collection = db["users"]

        # Verify connectivity during application startup.
        client.admin.command("ping")
        logger.info(
            "MongoDB connected successfully. Database: %s",
            MONGODB_DATABASE,
        )

    except PyMongoError:
        logger.exception("MongoDB connection failed.")
        client = None
        db = None
        cases_collection = None
        predictions_collection = None
        users_collection = None
else:
    logger.warning(
        "MONGODB_URI is missing. Database endpoints will be unavailable."
    )


# --------------------------------------------------
# 3. Load trained model and class names
# --------------------------------------------------

model = None
class_names = []

if MODEL_PATH.is_file() and CLASS_NAMES_PATH.is_file():
    try:
        model = tf.keras.models.load_model(MODEL_PATH)

        with CLASS_NAMES_PATH.open("r", encoding="utf-8") as file:
            class_names = json.load(file)

        if not isinstance(class_names, list):
            raise RuntimeError("Class names must be a JSON list.")

        if len(class_names) != int(model.output_shape[-1]):
            raise RuntimeError(
                "Model output count does not match the class names."
            )

        if len(class_names) != 6:
            raise RuntimeError("Expected six DermAI output classes.")

        logger.info("DermAI model loaded successfully.")
        logger.info("Model classes: %s", class_names)

    except Exception:
        model = None
        class_names = []
        logger.exception("Could not load the DermAI model.")

else:
    logger.warning(
        "Model or class names file is missing. "
        "Prediction endpoints will be unavailable."
    )


# --------------------------------------------------
# 4. FastAPI application and CORS
# --------------------------------------------------

app = FastAPI(
    title="DermAI API",
    description=(
        "DermAI experimental skin-image research prototype. "
        "Predictions are not medical diagnoses."
    ),
    version="2.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:5500",
        "http://localhost:5500",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


# --------------------------------------------------
# 5. Helper functions
# --------------------------------------------------

def require_database():
    if (
        client is None
        or db is None
        or cases_collection is None
        or predictions_collection is None
    ):
        raise HTTPException(
            status_code=503,
            detail="MongoDB is not configured or is unavailable.",
        )


def require_model():
    if model is None or not class_names:
        raise HTTPException(
            status_code=503,
            detail=(
                "The DermAI model is unavailable. Check "
                "outputs/dermai_model.keras and "
                "outputs/dermai_class_names.json."
            ),
        )


def prepare_image(image_path: Path) -> np.ndarray:
    """Resize an image and prepare it for model inference."""
    try:
        with Image.open(image_path) as image:
            image = image.convert("RGB")
            image = image.resize(
                IMAGE_SIZE,
                Image.Resampling.BILINEAR,
            )
            image_array = np.asarray(image, dtype=np.float32)

        image_array /= 255.0

        return np.expand_dims(image_array, axis=0)

    except (UnidentifiedImageError, OSError, ValueError):
        logger.exception("Could not preprocess image: %s", image_path.name)
        raise HTTPException(
            status_code=400,
            detail="Could not read the uploaded image.",
        )


def run_prediction(image_path: Path) -> dict:
    """Run experimental inference and return class probabilities."""
    require_model()

    image_batch = prepare_image(image_path)

    try:
        probabilities = model.predict(image_batch, verbose=0)[0]
    except Exception:
        logger.exception("Model inference failed.")
        raise HTTPException(
            status_code=500,
            detail="The model could not process this image.",
        )

    probabilities = np.asarray(probabilities, dtype=np.float64)

    if (
        probabilities.ndim != 1
        or len(probabilities) != len(class_names)
        or not np.all(np.isfinite(probabilities))
    ):
        logger.error("Model returned invalid prediction values.")
        raise HTTPException(
            status_code=500,
            detail="The model returned invalid prediction values.",
        )

    predicted_index = int(np.argmax(probabilities))

    return {
        "predicted_class": class_names[predicted_index],
        "model_score_percent": round(
            float(probabilities[predicted_index]) * 100,
            2,
        ),
        "class_probabilities": {
            name: round(float(probability) * 100, 2)
            for name, probability in zip(class_names, probabilities)
        },
    }


def mongo_failure(operation: str, exc: Exception):
    """Log internal database details while returning a safe API error."""
    logger.error(
        "MongoDB operation failed (%s): %r",
        operation,
        exc,
        exc_info=True,
    )


def remove_file(path: Path):
    """Remove a temporary upload without hiding the original error."""
    try:
        path.unlink(missing_ok=True)
    except OSError:
        logger.exception("Could not remove temporary file: %s", path)


# --------------------------------------------------
# 6. Health endpoints
# --------------------------------------------------

@app.get("/")
def home():
    return {
        "project": "DermAI",
        "message": "DermAI FastAPI backend is running",
        "version": "2.1.0",
    }


@app.get("/health")
def health():
    return {
        "status": "healthy",
        "service": "DermAI API",
        "model_loaded": model is not None,
    }


@app.get("/health/database")
def database_health():
    if client is None or db is None:
        raise HTTPException(
            status_code=503,
            detail="MongoDB is not configured or is unavailable.",
        )

    try:
        client.admin.command("ping")
        return {
            "status": "connected",
            "database": MONGODB_DATABASE,
        }

    except PyMongoError as exc:
        mongo_failure("health check", exc)
        raise HTTPException(
            status_code=503,
            detail="Could not connect to MongoDB.",
        )


# --------------------------------------------------
# 7. Upload image and create a case
# --------------------------------------------------

@app.post("/cases/upload", status_code=201)
async def upload_image(image: UploadFile = File(...)):
    require_database()

    if not image.filename:
        await image.close()
        raise HTTPException(
            status_code=400,
            detail="No file selected.",
        )

    extension = Path(image.filename).suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        await image.close()
        raise HTTPException(
            status_code=415,
            detail="Use JPG, JPEG, PNG, or WEBP images.",
        )

    image_id = uuid4().hex
    destination = UPLOAD_DIR / f"{image_id}{extension}"
    total_bytes = 0

    try:
        with destination.open("wb") as output:
            while True:
                chunk = await image.read(1024 * 1024)

                if not chunk:
                    break

                total_bytes += len(chunk)

                if total_bytes > MAX_UPLOAD_BYTES:
                    raise HTTPException(
                        status_code=413,
                        detail="Image must be 10 MB or smaller.",
                    )

                output.write(chunk)

        if total_bytes == 0:
            raise HTTPException(
                status_code=400,
                detail="The uploaded file is empty.",
            )

        # Verify the image format and file integrity.
        with Image.open(destination) as uploaded:
            uploaded.verify()

        now = datetime.now(timezone.utc)

        case_document = {
            "case_id": image_id,
            "user_id": None,
            "image_reference": str(
                destination.relative_to(BASE_DIR)
            ),
            "original_filename": Path(image.filename).name,
            "content_type": image.content_type,
            "file_size": total_bytes,
            "status": "uploaded",
            "created_at": now,
            "updated_at": now,
        }

        try:
            result = cases_collection.insert_one(case_document)
            logger.info(
                "Case saved successfully. case_id=%s, document_id=%s",
                image_id,
                result.inserted_id,
            )

        except Exception as exc:
            # Capture the actual cause, including document-encoding
            # errors, not only PyMongoError subclasses.
            mongo_failure("insert case", exc)
            remove_file(destination)
            raise HTTPException(
                status_code=503,
                detail="Could not save the case to MongoDB.",
            ) from exc

    except HTTPException:
        remove_file(destination)
        raise

    except (UnidentifiedImageError, OSError, ValueError) as exc:
        logger.warning("Upload validation failed: %r", exc)
        remove_file(destination)
        raise HTTPException(
            status_code=400,
            detail="The uploaded file is not a valid image.",
        ) from exc

    finally:
        await image.close()

    return {
        "case_id": image_id,
        "status": "uploaded",
        "message": "Image accepted and case saved to MongoDB.",
    }


# --------------------------------------------------
# 8. Predict for an uploaded case
# --------------------------------------------------

@app.post("/cases/{case_id}/predict")
def predict_case(case_id: str):
    require_database()
    require_model()

    try:
        case = cases_collection.find_one(
            {"case_id": case_id},
            {"_id": 0},
        )
    except PyMongoError as exc:
        mongo_failure("find case for prediction", exc)
        raise HTTPException(
            status_code=503,
            detail="Could not retrieve the case from MongoDB.",
        ) from exc

    if case is None:
        raise HTTPException(
            status_code=404,
            detail="Case not found. Upload the image first.",
        )

    image_path = BASE_DIR / case["image_reference"]

    if not image_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="The stored image file could not be found.",
        )

    result = run_prediction(image_path)
    now = datetime.now(timezone.utc)
    prediction_id = uuid4().hex

    prediction_document = {
        "prediction_id": prediction_id,
        "case_id": case_id,
        "predicted_class": result["predicted_class"],
        "model_score_percent": result["model_score_percent"],
        "class_probabilities": result["class_probabilities"],
        "model_version": MODEL_VERSION,
        "experimental_only": True,
        "created_at": now,
    }

    try:
        predictions_collection.insert_one(prediction_document)

        cases_collection.update_one(
            {"case_id": case_id},
            {
                "$set": {
                    "status": "prediction_completed",
                    "updated_at": now,
                }
            },
        )

    except PyMongoError as exc:
        mongo_failure("save prediction", exc)
        raise HTTPException(
            status_code=503,
            detail="Prediction ran, but the result could not be saved.",
        ) from exc

    return {
        "prediction_id": prediction_id,
        "case_id": case_id,
        **result,
        "experimental_only": True,
        "medical_notice": (
            "This experimental model is not validated for diagnosis. "
            "Its score is not a measure of medical certainty. "
            "Consult a qualified dermatologist for medical advice."
        ),
        "created_at": now.isoformat(),
    }


# --------------------------------------------------
# 9. Retrieve prediction history for a case
# --------------------------------------------------

@app.get("/cases/{case_id}/predictions")
def get_case_predictions(case_id: str):
    require_database()

    try:
        case_exists = cases_collection.find_one(
            {"case_id": case_id},
            {"_id": 1},
        )

        if case_exists is None:
            raise HTTPException(
                status_code=404,
                detail="Case not found.",
            )

        documents = list(
            predictions_collection.find(
                {"case_id": case_id},
                {"_id": 0},
            ).sort("created_at", -1)
        )

    except HTTPException:
        raise

    except PyMongoError as exc:
        mongo_failure("retrieve prediction history", exc)
        raise HTTPException(
            status_code=503,
            detail="Could not retrieve prediction history.",
        ) from exc

    for document in documents:
        if isinstance(document.get("created_at"), datetime):
            document["created_at"] = (
                document["created_at"].isoformat()
            )

    return {
        "case_id": case_id,
        "count": len(documents),
        "predictions": documents,
        "experimental_only": True,
    }


# --------------------------------------------------
# 10. Retrieve case details
# --------------------------------------------------

@app.get("/cases/{case_id}")
def get_case_details(case_id: str):
    require_database()

    try:
        case = cases_collection.find_one(
            {"case_id": case_id},
            {"_id": 0},
        )

    except PyMongoError as exc:
        mongo_failure("retrieve case details", exc)
        raise HTTPException(
            status_code=503,
            detail="Could not retrieve case details.",
        ) from exc

    if case is None:
        raise HTTPException(
            status_code=404,
            detail="Case not found.",
        )

    for field in ("created_at", "updated_at"):
        if isinstance(case.get(field), datetime):
            case[field] = case[field].isoformat()

    return {
        "case": case,
        "experimental_only": True,
    }
