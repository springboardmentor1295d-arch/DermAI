
from pathlib import Path
from uuid import uuid4
from io import BytesIO
from datetime import datetime, timedelta, timezone
import os
import re

import jwt
from dotenv import load_dotenv
from pymongo import MongoClient
from pymongo.errors import PyMongoError, DuplicateKeyError
from pwdlib import PasswordHash

from fastapi import (
    FastAPI,
    File,
    HTTPException,
    UploadFile,
    Depends,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, Field

from PIL import Image, ImageOps, UnidentifiedImageError


# --------------------------------------------------
# 1. FastAPI application
# --------------------------------------------------
app = FastAPI(
    title="DermAI API",
    description="Skin image upload with authenticated case ownership",
    version="0.4.0",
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
# 4. Environment and authentication configuration
# --------------------------------------------------
load_dotenv(PROJECT_DIR / ".env")

MONGODB_URI = os.getenv("MONGODB_URI")
MONGODB_DATABASE = os.getenv("MONGODB_DATABASE", "dermai_db")

JWT_SECRET = os.getenv("JWT_SECRET")

if not JWT_SECRET or len(JWT_SECRET) < 32:
    raise RuntimeError(
        "JWT_SECRET is missing or too short. "
        "Set a strong secret in the project .env file."
    )

JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_MINUTES = 30

password_hash = PasswordHash.recommended()
bearer_scheme = HTTPBearer(auto_error=False)


# --------------------------------------------------
# 5. MongoDB connection
# --------------------------------------------------
mongo_client = None
cases_collection = None
users_collection = None
mongo_error = None

if MONGODB_URI:
    try:
        mongo_client = MongoClient(
            MONGODB_URI,
            serverSelectionTimeoutMS=5000,
        )

        mongo_client.admin.command("ping")

        database = mongo_client[MONGODB_DATABASE]
        cases_collection = database["cases"]
        users_collection = database["users"]

        # Prevent duplicate accounts with the same normalized email.
        users_collection.create_index("email", unique=True)

        print("MongoDB Atlas connected successfully.")

    except PyMongoError as exc:
        mongo_error = str(exc)

        if mongo_client is not None:
            mongo_client.close()

        mongo_client = None
        cases_collection = None
        users_collection = None

        print("MongoDB unavailable. Database-backed endpoints will be unavailable.")
else:
    mongo_error = "MONGODB_URI is not configured."
    print("MongoDB URI not configured.")


# --------------------------------------------------
# 6. Request models
# --------------------------------------------------
class RegisterRequest(BaseModel):
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=1, max_length=128)


def normalize_email(email: str) -> str:
    email = email.strip().lower()

    # Basic format check without requiring another package.
    if not re.fullmatch(
        r"[^@\s]+@[^@\s]+\.[^@\s]+",
        email,
    ):
        raise HTTPException(
            status_code=422,
            detail="Enter a valid email address.",
        )

    return email


# --------------------------------------------------
# 7. JWT token creation
# --------------------------------------------------
def create_access_token(user_id: str) -> str:
    now = datetime.now(timezone.utc)

    payload = {
        "sub": user_id,
        "iat": now,
        "exp": now + timedelta(minutes=ACCESS_TOKEN_MINUTES),
    }

    return jwt.encode(
        payload,
        JWT_SECRET,
        algorithm=JWT_ALGORITHM,
    )


# --------------------------------------------------
# 8. Current-user authentication dependency
# --------------------------------------------------
def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(
        bearer_scheme
    ),
):
    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Authentication required. Please log in.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if users_collection is None or mongo_client is None:
        raise HTTPException(
            status_code=503,
            detail="User storage is unavailable.",
        )

    try:
        payload = jwt.decode(
            credentials.credentials,
            JWT_SECRET,
            algorithms=[JWT_ALGORITHM],
        )

        user_id = payload.get("sub")

        if not isinstance(user_id, str) or not user_id:
            raise HTTPException(
                status_code=401,
                detail="Invalid authentication token.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        user = users_collection.find_one(
            {"user_id": user_id},
            {"_id": 0, "password_hash": 0},
        )

    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    except PyMongoError as exc:
        raise HTTPException(
            status_code=503,
            detail="User storage is temporarily unavailable.",
        ) from exc

    if user is None:
        raise HTTPException(
            status_code=401,
            detail="User account not found.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return user


# --------------------------------------------------
# 9. User registration
# --------------------------------------------------
@app.post("/auth/register", status_code=201)
def register_user(data: RegisterRequest):
    if users_collection is None or mongo_client is None:
        raise HTTPException(
            status_code=503,
            detail="User storage is unavailable.",
        )

    email = normalize_email(data.email)

    try:
        mongo_client.admin.command("ping")

        user_record = {
            "user_id": str(uuid4()),
            "email": email,
            "password_hash": password_hash.hash(data.password),
            "created_at": datetime.now(timezone.utc).isoformat(),
        }

        users_collection.insert_one(user_record)

        return {
            "user_id": user_record["user_id"],
            "email": user_record["email"],
            "message": "Registration successful. You can now log in.",
        }

    except DuplicateKeyError as exc:
        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists.",
        ) from exc
    except PyMongoError as exc:
        raise HTTPException(
            status_code=503,
            detail="Registration could not be completed.",
        ) from exc


# --------------------------------------------------
# 10. User login
# --------------------------------------------------
@app.post("/auth/login")
def login_user(data: LoginRequest):
    if users_collection is None or mongo_client is None:
        raise HTTPException(
            status_code=503,
            detail="User storage is unavailable.",
        )

    email = normalize_email(data.email)

    try:
        mongo_client.admin.command("ping")
        user = users_collection.find_one({"email": email})
    except PyMongoError as exc:
        raise HTTPException(
            status_code=503,
            detail="Login is temporarily unavailable.",
        ) from exc

    if user is None or not password_hash.verify(
        data.password,
        user["password_hash"],
    ):
        raise HTTPException(
            status_code=401,
            detail="Incorrect email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return {
        "access_token": create_access_token(user["user_id"]),
        "token_type": "bearer",
        "expires_in": ACCESS_TOKEN_MINUTES * 60,
    }


# --------------------------------------------------
# 11. Current-user endpoint
# --------------------------------------------------
@app.get("/auth/me")
def get_my_profile(
    current_user: dict = Depends(get_current_user),
):
    return {
        "user_id": current_user["user_id"],
        "email": current_user["email"],
        "created_at": current_user["created_at"],
    }


# --------------------------------------------------
# 12. Home route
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
# 13. API health route
# --------------------------------------------------
@app.get("/health")
def health():
    return {
        "status": "healthy",
        "service": "DermAI API",
        "model": "MobileNetV2 baseline",
    }


# --------------------------------------------------
# 14. MongoDB health route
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
# 15. Upload image and create an owned case
# --------------------------------------------------
@app.post("/cases/upload", status_code=201)
async def upload_image(
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user),
):
    if cases_collection is None or mongo_client is None:
        await file.close()
        raise HTTPException(
            status_code=503,
            detail="Case storage is unavailable. Please try again later.",
        )

    saved_path = None

    try:
        content = await file.read(MAX_FILE_SIZE + 1)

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

        created_at = datetime.now(timezone.utc).isoformat()

        case_record = {
            "case_id": case_id,
            "user_id": current_user["user_id"],
            "status": "uploaded",
            "storage_key": saved_name,
            "created_at": created_at,
            "width": width,
            "height": height,
            "format": image_format,
        }

        mongo_client.admin.command("ping")
        cases_collection.insert_one(case_record.copy())

        return {
            "case_id": case_id,
            "status": "uploaded",
            "storage_key": saved_name,
            "created_at": created_at,
            "width": width,
            "height": height,
            "format": image_format,
            "message": "Image uploaded and case saved. AI analysis has not been run.",
        }

    except HTTPException:
        if saved_path is not None:
            saved_path.unlink(missing_ok=True)
        raise
    except (PyMongoError, OSError, TypeError, ValueError) as exc:
        if saved_path is not None:
            saved_path.unlink(missing_ok=True)

        print("Case upload or persistence failed.")

        raise HTTPException(
            status_code=503,
            detail="The case could not be saved. Please try again later.",
        ) from exc
    finally:
        await file.close()


# --------------------------------------------------
# 16. Retrieve only the current user's case
# --------------------------------------------------
@app.get("/cases/{case_id}")
def get_case(
    case_id: str,
    current_user: dict = Depends(get_current_user),
):
    if cases_collection is None or mongo_client is None:
        raise HTTPException(
            status_code=503,
            detail="Case storage is unavailable. Please try again later.",
        )

    try:
        mongo_client.admin.command("ping")

        document = cases_collection.find_one(
            {
                "case_id": case_id,
                "user_id": current_user["user_id"],
            }
        )

    except PyMongoError as exc:
        print("Case retrieval failed.")

        raise HTTPException(
            status_code=503,
            detail="Case storage is temporarily unavailable.",
        ) from exc

    if document is None:
        # Same response for missing cases and cases owned by someone else.
        raise HTTPException(
            status_code=404,
            detail="Case not found.",
        )

    document.pop("_id", None)
    document.pop("user_id", None)

    return document
