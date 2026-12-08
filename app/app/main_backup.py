
from pathlib import Path
from uuid import uuid4
from io import BytesIO

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, ImageOps, UnidentifiedImageError

from app.ml.predict import predict_image


# --------------------------------------------------
# 1. FastAPI application
# --------------------------------------------------
app = FastAPI(
    title="DermAI API",
    description="Skin image upload and experimental AI prediction",
    version="0.2.0",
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

# In-memory storage for this prototype.
cases = {}


# --------------------------------------------------
# 4. Home route
# --------------------------------------------------
@app.get("/")
def home():
    return {
        "message": "Welcome to DermAI API",
        "service": "DermAI",
        "version": app.version,
        "docs": "/docs",
        "health": "/health",
    }


# --------------------------------------------------
# 5. Health route
# --------------------------------------------------
@app.get("/health")
def health():
    return {
        "status": "healthy",
        "service": "DermAI API",
        "model": "MobileNetV2 baseline",
    }


# --------------------------------------------------
# 6. Upload image and predict
# --------------------------------------------------
@app.post("/cases/upload", status_code=201)
async def upload_image(file: UploadFile = File(...)):

    # Read only up to the allowed limit plus one byte.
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
        # First pass: validate image format and dimensions.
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

        # Second pass: normalize orientation and color mode.
        with Image.open(BytesIO(content)) as image:
            image = ImageOps.exif_transpose(image).convert("RGB")
            image.load()

            width, height = image.size

            case_id = str(uuid4())
            saved_name = f"{case_id}.jpg"
            saved_path = UPLOAD_DIR / saved_name

            # Save normalized image as JPEG.
            image.save(
                saved_path,
                format="JPEG",
                quality=95,
            )

        # Run model prediction on the normalized image.
        try:
            prediction = predict_image(str(saved_path))

        except Exception as exc:
            # Remove the uploaded file if inference fails.
            saved_path.unlink(missing_ok=True)

            print(f"Prediction failed: {exc}")

            raise HTTPException(
                status_code=500,
                detail="AI prediction failed. Please try another image.",
            ) from exc

        # Store the case information in memory.
        cases[case_id] = {
            "case_id": case_id,
            "status": "prediction_completed",
            "stored_filename": saved_name,
            "width": width,
            "height": height,
            "format": image_format,
            "prediction": prediction,
        }

        # Return upload information and model prediction.
        return {
            "case_id": case_id,
            "status": "prediction_completed",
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
