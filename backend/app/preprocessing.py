"""Initial preprocessing pipeline (steps 3-7). Pure Pillow / NumPy / OpenCV: no web framework, no database,
so it can be tested and reused by training code later.

Pipeline:  encoded bytes -> decode -> fix EXIF orientation -> RGB (alpha composited) -> quality report
           -> resize to a square -> uint8 RGB array (+ PNG bytes)  ... model input = to_model_input(array)

Design choices (all PROVISIONAL until the baseline model is chosen; every one is recorded in `parameters`):
  * target size 224x224, 3 channels, RGB order, uint8
  * aspect ratio: "pad" (letterbox with black, keeps the whole lesion area, no distortion) or "center_crop"
  * interpolation: Lanczos (good anti-aliasing when shrinking large phone photos)
  * normalization: x / 255 -> float32 in [0, 1], applied ONLY in to_model_input(), never to stored images
  * quality thresholds are None (= measure only) until calibrated on representative images
The original file is never modified: this module only reads bytes and returns new data.
"""
import io
from dataclasses import asdict, dataclass, field

import cv2
import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

PREPROCESSING_VERSION = "pre-0.1.0"
_ALLOWED_FORMATS = ("JPEG", "MPO", "PNG")
_EXIF_ORIENTATION = 0x0112


class PreprocessError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code, self.message = code, message


@dataclass(frozen=True)
class PreprocessConfig:
    target_size: int = 224
    resize_mode: str = "pad"                 # "pad" or "center_crop"
    pad_color: tuple = (0, 0, 0)
    alpha_background: tuple = (255, 255, 255)  # transparent pixels are composited onto this colour
    min_side_px: int = 224                   # below this the quality status is "reject"
    quality_thumb_px: int = 512              # statistics are computed on a copy with at most this long side
    dark_level: int = 10                     # grey level below which a pixel counts as near-black
    bright_level: int = 245                  # grey level above which a pixel counts as near-white
    # Warning thresholds. None = measure only. Calibrate on representative images before using (see README).
    blur_warn_below: float | None = None
    brightness_warn_below: float | None = None
    brightness_warn_above: float | None = None
    contrast_warn_below: float | None = None


@dataclass
class QualityReport:
    status: str                              # "pass" | "warning" | "reject"
    reasons: list
    measurements: dict
    notes: list


@dataclass
class PreprocessResult:
    image: np.ndarray                        # (target, target, 3) uint8, RGB
    png_bytes: bytes
    original_size: tuple                     # (width, height) as stored in the file
    oriented_size: tuple                     # (width, height) after applying EXIF orientation
    exif_orientation: int | None
    orientation_applied: bool
    output_size: tuple
    quality: QualityReport
    parameters: dict = field(default_factory=dict)
    version: str = PREPROCESSING_VERSION


def load_oriented_rgb(data: bytes, config: PreprocessConfig = PreprocessConfig()):
    """Decode, apply EXIF orientation exactly once, and convert to RGB. Returns (image, info dict)."""
    try:
        with Image.open(io.BytesIO(data)) as im:
            if im.format not in _ALLOWED_FORMATS:
                raise PreprocessError("unsupported_image_format", "Only JPEG and PNG images are supported.")
            im.load()  # full decode: truncated or damaged data fails here
            original_size = im.size
            tag = im.getexif().get(_EXIF_ORIENTATION)
            oriented = ImageOps.exif_transpose(im)  # a transposed copy; the orientation tag is removed from it
            rgb = _to_rgb(oriented, config.alpha_background)
    except PreprocessError:
        raise
    except UnidentifiedImageError:
        raise PreprocessError("invalid_image", "The data is not a readable image.")
    except (OSError, SyntaxError, ValueError, EOFError):
        raise PreprocessError("corrupted_image", "The image is corrupted or incomplete.")
    if rgb.width < 1 or rgb.height < 1:
        raise PreprocessError("invalid_image", "The image has no pixels.")
    info = {"original_size": original_size, "oriented_size": rgb.size, "exif_orientation": tag,
            "orientation_applied": tag in (2, 3, 4, 5, 6, 7, 8)}
    return rgb, info


def _to_rgb(im: Image.Image, background: tuple) -> Image.Image:
    """One colour convention: 3-channel RGB. Grayscale is replicated to 3 channels; transparency is
    composited onto `background` (Pillow already uses RGB order, so there is no BGR swap to undo)."""
    if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
        rgba = im.convert("RGBA")
        canvas = Image.new("RGBA", rgba.size, tuple(background) + (255,))
        return Image.alpha_composite(canvas, rgba).convert("RGB")
    return im.convert("RGB")


def measure_quality(rgb: Image.Image, config: PreprocessConfig = PreprocessConfig()) -> dict:
    """Quality MEASUREMENTS only (no decisions). Statistics come from a grey-scale copy with at most
    `quality_thumb_px` pixels on the long side, so scores are comparable between a 0.1 and a 12 megapixel photo
    (the variance of the Laplacian grows with resolution)."""
    thumb = rgb.copy()
    thumb.thumbnail((config.quality_thumb_px, config.quality_thumb_px), Image.Resampling.LANCZOS)
    arr = np.asarray(thumb, dtype=np.float32)
    gray = arr @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    return {"width": rgb.width, "height": rgb.height,
            "blur_laplacian_variance": float(cv2.Laplacian(gray, cv2.CV_32F).var()),
            "brightness_mean": float(gray.mean()), "contrast_std": float(gray.std()),
            "fraction_near_black": float((gray < config.dark_level).mean()),
            "fraction_near_white": float((gray > config.bright_level).mean())}


def assess_quality(rgb: Image.Image, config: PreprocessConfig = PreprocessConfig()) -> QualityReport:
    """Measure blur, brightness, contrast and resolution. A measurement is not a diagnosis of 'bad':
    status "warning"/"reject" only appears for thresholds that have been explicitly set."""
    m = measure_quality(rgb, config)
    reasons, status = [], "pass"
    if min(rgb.size) < config.min_side_px:
        status = "reject"
        reasons.append(f"shorter side {min(rgb.size)} px is below the minimum of {config.min_side_px} px")
    warnings = []
    if config.blur_warn_below is not None and m["blur_laplacian_variance"] < config.blur_warn_below:
        warnings.append("image may be blurry (low Laplacian variance)")
    if config.brightness_warn_below is not None and m["brightness_mean"] < config.brightness_warn_below:
        warnings.append("image may be too dark")
    if config.brightness_warn_above is not None and m["brightness_mean"] > config.brightness_warn_above:
        warnings.append("image may be too bright")
    if config.contrast_warn_below is not None and m["contrast_std"] < config.contrast_warn_below:
        warnings.append("image may have low contrast")
    if warnings and status == "pass":
        status = "warning"
    reasons += warnings
    notes = ["Lesion visibility and background interference are NOT assessed automatically; "
             "they need user confirmation or manual review."]
    uncalibrated = [n for n, v in (("blur", config.blur_warn_below), ("brightness", config.brightness_warn_below),
                                   ("contrast", config.contrast_warn_below)) if v is None]
    if uncalibrated:
        notes.append("Thresholds not calibrated for: " + ", ".join(uncalibrated) + " (measured and recorded only).")
    return QualityReport(status=status, reasons=reasons, measurements=m, notes=notes)


def resize_square(rgb: Image.Image, size: int, mode: str, pad_color: tuple) -> Image.Image:
    w, h = rgb.size
    if mode == "pad":  # scale the long side to `size`, centre on a square canvas: no distortion, nothing cut off
        scale = size / max(w, h)
        new_w, new_h = max(1, round(w * scale)), max(1, round(h * scale))
        resized = rgb.resize((new_w, new_h), Image.Resampling.LANCZOS)
        canvas = Image.new("RGB", (size, size), tuple(pad_color))
        canvas.paste(resized, ((size - new_w) // 2, (size - new_h) // 2))
        return canvas
    if mode == "center_crop":  # scale the short side to `size`, cut the centre: no padding, edges are lost
        scale = size / min(w, h)
        new_w, new_h = max(size, round(w * scale)), max(size, round(h * scale))
        resized = rgb.resize((new_w, new_h), Image.Resampling.LANCZOS)
        left, top = (new_w - size) // 2, (new_h - size) // 2
        return resized.crop((left, top, left + size, top + size))
    raise ValueError(f"unknown resize_mode: {mode!r}")


def preprocess_image_bytes(data: bytes, config: PreprocessConfig = PreprocessConfig()) -> PreprocessResult:
    """Full pipeline for one encoded image. Raises PreprocessError for undecodable input."""
    rgb, info = load_oriented_rgb(data, config)
    quality = assess_quality(rgb, config)
    out = resize_square(rgb, config.target_size, config.resize_mode, config.pad_color)
    array = np.asarray(out, dtype=np.uint8)
    buf = io.BytesIO()
    out.save(buf, format="PNG")  # lossless, so the stored processed image equals the array exactly
    parameters = {**asdict(config), "interpolation": "LANCZOS", "colour_space": "RGB, 8-bit",
                  "orientation": "ImageOps.exif_transpose (applied once, tag removed)",
                  "normalization": "x/255 -> float32 [0,1], applied at model-input time by to_model_input()",
                  "output_format": "PNG, uint8, HxWx3"}
    return PreprocessResult(image=array, png_bytes=buf.getvalue(), original_size=info["original_size"],
                            oriented_size=info["oriented_size"], exif_orientation=info["exif_orientation"],
                            orientation_applied=info["orientation_applied"], output_size=out.size,
                            quality=quality, parameters=parameters)


def to_model_input(image: np.ndarray) -> np.ndarray:
    """uint8 (H, W, 3) RGB -> float32 (H, W, 3) in [0, 1]. Refuses anything that is not uint8, which is how
    'normalize exactly once' is enforced. (Model-specific mean/std standardization is a later, model-dependent step.)"""
    if image.dtype != np.uint8 or image.ndim != 3 or image.shape[2] != 3:
        raise ValueError("expected a uint8 array of shape (H, W, 3); it may already be normalized")
    return image.astype(np.float32) / 255.0
