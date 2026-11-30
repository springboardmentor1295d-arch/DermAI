from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_ROOT = Path(__file__).resolve().parents[1]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        extra="ignore",
    )

    secret_key: str = "dev-only-change-me"
    access_token_expire_minutes: int = 120
    database_url: str = "sqlite:///./dermai.db"
    storage_dir: str = "./storage"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000,http://localhost:5174,http://127.0.0.1:5174"
    max_upload_bytes: int = 10 * 1024 * 1024
    min_image_side: int = 64
    warn_image_side: int = 224
    target_size: int = 224
    preprocess_version: str = "1.0.0"
    brightness_low: float = 40.0
    brightness_high: float = 220.0
    contrast_low: float = 15.0
    blur_warn: float = 50.0
    dark_pixel_threshold: float = 40.0
    bright_pixel_threshold: float = 220.0
    extreme_pixel_fraction_warn: float = 0.5
    jwt_algorithm: str = "HS256"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def storage_path(self) -> Path:
        path = Path(self.storage_dir)
        if not path.is_absolute():
            path = BACKEND_ROOT / path
        return path


settings = Settings()
