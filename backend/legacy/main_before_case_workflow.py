
from pathlib import Path
from uuid import uuid4
from io import BytesIO
import os

from dotenv import load_dotenv
from pymongo import MongoClient
from pymongo.errors import PyMongoError

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.encoders import jsonable_encoder

from PIL import Image, ImageOps, UnidentifiedImageError

from app.ml.predict import predict_image


# --------------------------------------------------
# 1. FastAPI application
# --------------------------------------------------
app = FastAPI(
    title="DermAI API",
    description="Skin image upload and experimental AI prediction",
    version="0.3.0",
)


# --------------------------------------------------
# 2. CORS configuration
# --------------------------------------------------
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:5500",
        "http://localhost:5500",
        "http://127.0.0.1:5501",
        "http://localhost:5501",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


# --------------------------------------------------
# 3. Directories and upload settings
# --------------------------------------------------
PROJECT_DIR = Path(__file__).resolve().parents[2]
UPLOAD_DIR = PROJECT_DIR / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

MAX_FILE_SIZE = 10 * 1024 * 1024
MAX_IMAGE_PIXELS = 20_000_000

ALLOWED_FORMATS = {
    "JPEG": ".jpg",
    "PNG": ".png",
    "WEBP": ".webp",
}


# --------------------------------------------------
# 4. MongoDB Atlas configuration
# --------------------------------------------------
load_dotenv(PROJECT_DIR / ".env")

MONGODB_URI = os.getenv("MONGODB_URI")
MONGODB_DATABASE = os.getenv("MONGODB_DATABASE", "dermai_db")

mongo_client = None
cases_collection = None
mongo_error = None

if MONGODB_URI:
    try:
        mongo_client = MongoClient(
            MONGODB_URI,
            serverSelectionTimeoutMS=5000,
        )

        mongo_client.admin.command("ping")

        cases_collection = mongo_client[MONGODB_DATABASE]["cases"]

        print("MongoDB Atlas connected successfully.")

    except PyMongoError as exc:
        mongo_error = str(exc)

        if mongo_client is not None:
            mongo_client.close()

        mongo_client = None
        cases_collection = None

        print(
            "MongoDB unavailable. "
            "The API will use in-memory fallback storage."
        )
else:
    mongo_error = "MONGODB_URI is not configured."
    print("MongoDB URI not configured.")


# Temporary fallback storage.
# Cases in this dictionary disappear when the server restarts.
cases = {}


# --------------------------------------------------
# 5. Home route
# --------------------------------------------------
@app.get("/")
def home():
    return {
        "message": "Welcome to DermAI API",
        "service": "DermAI",
        "version": app.version,
        "docs": "/docs",
        "health": "/health",
        "database_health": "/health/database",
    }


# --------------------------------------------------
# 6. API health route
# --------------------------------------------------
@app.get("/health")
def health():
    return {
        "status": "healthy",
        "service": "DermAI API",
        "model": "MobileNetV2 baseline",
    }


# --------------------------------------------------
# 7. MongoDB health route
# --------------------------------------------------
@app.get("/health/database")
def database_health():
    if mongo_client is None or cases_collection is None:
        return {
            "status": "disconnected",
            "database": MONGODB_DATABASE,
            "message": "MongoDB is not connected.",
        }

    try:
        mongo_client.admin.command("ping")

        return {
            "status": "connected",
            "database": MONGODB_DATABASE,
            "message": "MongoDB connection successful.",
        }

    except PyMongoError:
        return {
            "status": "disconnected",
            "database": MONGODB_DATABASE,
            "message": "MongoDB connection failed.",
        }


# --------------------------------------------------
# 8. Upload image and predict
# --------------------------------------------------
@app.post("/cases/upload", status_code=201)
async def upload_image(file: UploadFile = File(...)):

    # Read only up to the maximum size plus one byte.
    content = await file.read(MAX_FILE_SIZE + 1)
    await file.close()

    if not content:
        raise HTTPException(
            status_code=400,
            detail="The uploaded file is empty.",
        )

    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="Maximum file size is 10 MB.",
        )

    try:
        # Validate the uploaded image.
        with Image.open(BytesIO(content)) as image:
            image_format = image.format

            if image_format not in ALLOWED_FORMATS:
                raise HTTPException(
                    status_code=415,
                    detail="Upload a JPEG, PNG, or WebP image.",
                )

            if image.width * image.height > MAX_IMAGE_PIXELS:
                raise HTTPException(
                    status_code=413,
                    detail="Image dimensions are too large.",
                )

            image.verify()

        # Normalize orientation and convert to RGB.
        with Image.open(BytesIO(content)) as image:
            image = ImageOps.exif_transpose(image).convert("RGB")
            image.load()

            width, height = image.size

            case_id = str(uuid4())
            saved_name = f"{case_id}.jpg"
            saved_path = UPLOAD_DIR / saved_name

            image.save(
                saved_path,
                format="JPEG",
                quality=95,
            )

        # Run the existing MobileNetV2 prediction.
        try:
            prediction = predict_image(str(saved_path))

        except Exception as exc:
            saved_path.unlink(missing_ok=True)

            print(f"Prediction failed: {exc}")

            raise HTTPException(
                status_code=500,
                detail="AI prediction failed. Please try another image.",
            ) from exc

        # Build a document for MongoDB.
        case_record = {
            "case_id": case_id,
            "status": "prediction_completed",
            "stored_filename": saved_name,
            "width": width,
            "height": height,
            "format": image_format,
            "prediction": prediction,
        }

        # Keep the in-memory fallback.
        cases[case_id] = case_record.copy()

        # Persist the case in MongoDB when available.
        database_saved = False

        if cases_collection is not None:
            try:
                mongo_document = jsonable_encoder(case_record)
                cases_collection.insert_one(mongo_document)

                database_saved = True
                print(f"Case {case_id} saved to MongoDB.")

            except (PyMongoError, TypeError, ValueError) as exc:
                print(f"MongoDB case save failed: {exc}")

        # Return the prediction and persistence status.
        return {
            "case_id": case_id,
            "status": "prediction_completed",
            "database_saved": database_saved,
            "message": (
                "Experimental AI prediction completed. "
                "This result is not a medical diagnosis."
            ),
            "image": {
                "width": width,
                "height": height,
                "format": image_format,
                "color_mode": "RGB",
            },
            "prediction": prediction,
        }

    except HTTPException:
        raise

    except (
        UnidentifiedImageError,
        OSError,
        Image.DecompressionBombError,
    ) as exc:
        raise HTTPException(
            status_code=400,
            detail="Invalid or corrupted image file.",
        ) from exc


# --------------------------------------------------
# 9. Retrieve a saved case
# --------------------------------------------------
@app.get("/cases/{case_id}")
def get_case(case_id: str):

    # Search MongoDB first.
    if cases_collection is not None:
        try:
            document = cases_collection.find_one(
                {"case_id": case_id}
            )

            if document is not None:
                document.pop("_id", None)
                return document

        except PyMongoError as exc:
            print(f"MongoDB case retrieval failed: {exc}")

    # Fall back to in-memory storage.
    case_record = cases.get(case_id)

    if case_record is not None:
        return case_record

    raise HTTPException(
        status_code=404,
        detail="Case not found.",
    )
