from pathlib import Path

from app.config import settings


def ensure_storage() -> Path:
    root = settings.storage_path
    (root / "originals").mkdir(parents=True, exist_ok=True)
    (root / "processed").mkdir(parents=True, exist_ok=True)
    (root / "gradcam").mkdir(parents=True, exist_ok=True)
    return root


def original_path(case_id: str, filename: str) -> Path:
    folder = ensure_storage() / "originals" / case_id
    folder.mkdir(parents=True, exist_ok=True)
    return folder / filename


def processed_path(case_id: str) -> Path:
    folder = ensure_storage() / "processed" / case_id
    folder.mkdir(parents=True, exist_ok=True)
    return folder / "processed.png"


def gradcam_overlay_path(case_id: str) -> Path:
    folder = ensure_storage() / "gradcam" / case_id
    folder.mkdir(parents=True, exist_ok=True)
    return folder / "gradcam_overlay.png"


def gradcam_heatmap_path(case_id: str) -> Path:
    folder = ensure_storage() / "gradcam" / case_id
    folder.mkdir(parents=True, exist_ok=True)
    return folder / "gradcam_heatmap.png"


def remove_case_files(case_id: str) -> None:
    root = settings.storage_path
    for folder in (
        root / "originals" / case_id,
        root / "processed" / case_id,
        root / "gradcam" / case_id,
    ):
        if folder.exists():
            for child in folder.iterdir():
                child.unlink(missing_ok=True)
            folder.rmdir()
