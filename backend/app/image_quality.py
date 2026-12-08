"""Image-quality assessment (Milestone 3): is this photo technically suitable for analysis?

SCOPE: this module judges the PHOTO, never the skin. It does not look for a lesion and never predicts a disease.
It is pure Python (Pillow, NumPy, OpenCV): no web framework and no database, so it is easy to test and to call
from the API. The measurements reuse app/preprocessing.py and the file checks reuse app/validation.py, so the
image-processing logic exists only once.

Result: one of four statuses
  invalid             the file cannot be used (missing, empty, too large, not an image, corrupted, unsupported type)
  poor_quality        at least one SERIOUS issue (low resolution, blur, under/over-exposure)  -> recapture
  acceptable_quality  only MINOR issues (slightly soft, large dark/bright area, low contrast)  -> usable, tips given
  good_quality        no issue found

The decision rules are plain comparisons against the thresholds in QualityConfig. Every threshold is configurable
(code or DERMAI_QUALITY_* environment variables) and is PROVISIONAL until calibrated on labelled images
(notebooks/10_image_quality_validation.ipynb). `rules.thresholds_calibrated` in every result says so.
"""
import logging
import os
from dataclasses import asdict, dataclass, field, fields, replace
from pathlib import Path

from . import preprocessing as pre
from .validation import ImageRejected, validate_image_bytes

log = logging.getLogger("dermai")

QUALITY_RULES_VERSION = "iq-0.1.0"
STATUSES = ("good_quality", "acceptable_quality", "poor_quality", "invalid")


@dataclass(frozen=True)
class QualityConfig:
    # ---- file and dimension limits: breaking one makes the file "invalid" ----
    max_bytes: int = 10 * 1024 * 1024
    max_pixels: int = 50_000_000
    # ---- how the measurements are taken ----
    thumb_px: int = 512                  # statistics use a copy with at most this long side
    dark_level: int = 10                 # grey level (0-255) at or below which a pixel is "extremely dark"
    bright_level: int = 245              # grey level at or above which a pixel is "extremely bright"
    # ---- decision thresholds (PROVISIONAL until calibrated on labelled images) ----
    min_side_px: int = 224               # SERIOUS low_resolution: shorter side below this
    blur_poor_below: float = 20.0        # SERIOUS possible_blur: Laplacian variance below this
    blur_warn_below: float = 40.0        # minor slightly_soft: Laplacian variance below this (but not poor)
    underexposed_below: float = 40.0     # SERIOUS possible_underexposure: mean grey level below this
    overexposed_above: float = 215.0     # SERIOUS possible_overexposure: mean grey level above this
    large_dark_fraction: float = 0.50    # minor large_dark_region: share of extremely dark pixels above this
    large_bright_fraction: float = 0.50  # minor large_bright_region
    low_contrast_below: float = 15.0     # minor low_contrast: grey-level standard deviation below this
    thresholds_calibrated: bool = False  # set True only after validating the thresholds (see notebook 10)

    def validate(self) -> "QualityConfig":
        problems = []
        if min(self.max_bytes, self.max_pixels, self.thumb_px, self.min_side_px) < 1:
            problems.append("limits and sizes must be positive")
        if self.blur_warn_below < self.blur_poor_below:
            problems.append("blur_warn_below must be >= blur_poor_below")
        if self.underexposed_below >= self.overexposed_above:
            problems.append("underexposed_below must be < overexposed_above")
        if not (0 <= self.large_dark_fraction <= 1 and 0 <= self.large_bright_fraction <= 1):
            problems.append("fractions must be between 0 and 1")
        if not (0 <= self.dark_level < self.bright_level <= 255):
            problems.append("need 0 <= dark_level < bright_level <= 255")
        if problems:
            raise ValueError("invalid quality configuration: " + "; ".join(problems))
        return self

    @classmethod
    def from_env(cls, base: "QualityConfig | None" = None, prefix: str = "DERMAI_QUALITY_", environ=None):
        """Override any field with an environment variable named PREFIX + FIELD, e.g. DERMAI_QUALITY_BLUR_POOR_BELOW=25."""
        environ = os.environ if environ is None else environ
        base = base or cls()
        updates = {}
        for f in fields(cls):
            raw = environ.get(prefix + f.name.upper())
            if raw is None or raw.strip() == "":
                continue
            kind = type(getattr(base, f.name))
            try:
                updates[f.name] = raw.strip().lower() in ("1", "true", "yes") if kind is bool else kind(raw)
            except ValueError as exc:
                raise ValueError(f"{prefix}{f.name.upper()}={raw!r} is not a valid {kind.__name__}") from exc
        return replace(base, **updates).validate()

    def thresholds(self) -> dict:
        names = ("min_side_px", "blur_poor_below", "blur_warn_below", "underexposed_below", "overexposed_above",
                 "large_dark_fraction", "large_bright_fraction", "low_contrast_below")
        return {n: getattr(self, n) for n in names}


# code -> (severity, message template, advice for the user)
ISSUE_CATALOG = {
    "low_resolution": ("serious", "The image has too few pixels (shorter side {value:.0f} px; at least {threshold:.0f} px are needed).",
                       "Take the photo a little closer to the skin area and upload the original file, not a shrunken copy."),
    "possible_blur": ("serious", "The image looks out of focus (sharpness score {value:.1f}, below {threshold:.1f}).",
                      "Hold the phone steady, tap the skin area on the screen to focus, and keep a short distance."),
    "slightly_soft": ("minor", "The image is slightly soft (sharpness score {value:.1f}, below {threshold:.1f}).",
                      "A steadier shot would give a sharper image."),
    "possible_underexposure": ("serious", "The image is very dark (average brightness {value:.0f} of 255, below {threshold:.0f}).",
                               "Use even daylight or a bright room, and avoid casting a shadow on the skin."),
    "possible_overexposure": ("serious", "The image is very bright (average brightness {value:.0f} of 255, above {threshold:.0f}).",
                              "Avoid direct flash, glare and strong sunlight on the skin."),
    "large_dark_region": ("minor", "A large part of the image is almost black ({value:.0%} of the pixels; limit {threshold:.0%}).",
                          "Check for shadows or an object covering the skin."),
    "large_bright_region": ("minor", "A large part of the image is almost white ({value:.0%} of the pixels; limit {threshold:.0%}).",
                            "Check for glare or reflections."),
    "low_contrast": ("minor", "The image has little contrast (spread {value:.1f}, below {threshold:.1f}).",
                     "Even, brighter light usually helps."),
}
_INVALID_ADVICE = "Upload a JPEG or PNG photo that opens normally on your device."
LIMITATIONS = (
    "These measurements are proxies: they do not prove that a lesion is visible, centred or in focus.",
    "Lesion visibility and background interference are not assessed automatically; the user must confirm them.",
    "This check only judges the photo. It does not look at the lesion and never predicts a disease.",
)


@dataclass(frozen=True)
class QualityIssue:
    code: str
    severity: str                      # "serious" or "minor"
    message: str
    value: float | int | str | None = None
    threshold: float | int | None = None


@dataclass
class QualityResult:
    status: str
    valid: bool
    analysis_allowed: bool             # False for poor_quality and invalid: do not continue to analysis
    recapture_recommended: bool        # True for poor_quality and invalid: ask the user for another image
    issues: list
    measurements: dict
    message: str
    advice: list
    rules: dict
    limitations: list = field(default_factory=lambda: list(LIMITATIONS))

    def to_dict(self) -> dict:
        return asdict(self)            # plain dicts/lists/numbers only: JSON-safe


def _rules(config: QualityConfig) -> dict:
    return {"version": QUALITY_RULES_VERSION, "thresholds_calibrated": config.thresholds_calibrated,
            "thresholds": config.thresholds()}


def _limitations(config: QualityConfig) -> list:
    extra = [] if config.thresholds_calibrated else [
        "The decision thresholds are provisional and have not yet been calibrated on labelled images."]
    return list(LIMITATIONS) + extra


def _invalid(config: QualityConfig, code: str, message: str, measurements: dict | None = None) -> QualityResult:
    return QualityResult(
        status="invalid", valid=False, analysis_allowed=False, recapture_recommended=True,
        issues=[asdict(QualityIssue(code, "serious", message))], measurements=measurements or {},
        message=f"The file cannot be used: {message[0].lower() + message[1:]} {_INVALID_ADVICE}",
        advice=[_INVALID_ADVICE], rules=_rules(config), limitations=_limitations(config))


def _read_source(source, config: QualityConfig):
    """Return (bytes, None) or (None, (code, message)). Never raises for ordinary bad input."""
    if isinstance(source, (str, Path)):
        path = Path(source)
        if not path.exists():
            return None, ("file_not_found", "The file does not exist.")
        if not path.is_file():
            return None, ("not_a_file", "The path is not a file.")
        if path.stat().st_size > config.max_bytes:        # do not read a huge file into memory
            return None, ("file_too_large", f"The file is larger than the {config.max_bytes / 1_048_576:.0f} MB limit.")
        return path.read_bytes(), None
    if isinstance(source, (bytes, bytearray, memoryview)):
        return bytes(source), None
    if hasattr(source, "read"):
        return source.read(config.max_bytes + 1), None    # at most limit+1 bytes
    return None, ("unsupported_input", "The input must be a file path, bytes or a file-like object.")


def _issue(code: str, value, threshold) -> QualityIssue:
    severity, template, _ = ISSUE_CATALOG[code]
    return QualityIssue(code, severity, template.format(value=value, threshold=threshold),
                        round(value, 4) if isinstance(value, float) else value, threshold)


def decide(measurements: dict, config: QualityConfig) -> list:
    """The decision rules, kept as a separate pure function so they can be tested and tuned without any image."""
    issues = []
    side = min(measurements["width"], measurements["height"])
    blur, bright = measurements["blur_laplacian_variance"], measurements["brightness_mean"]
    if side < config.min_side_px:
        issues.append(_issue("low_resolution", side, config.min_side_px))
    if blur < config.blur_poor_below:
        issues.append(_issue("possible_blur", blur, config.blur_poor_below))
    elif blur < config.blur_warn_below:
        issues.append(_issue("slightly_soft", blur, config.blur_warn_below))
    if bright < config.underexposed_below:
        issues.append(_issue("possible_underexposure", bright, config.underexposed_below))
    elif bright > config.overexposed_above:
        issues.append(_issue("possible_overexposure", bright, config.overexposed_above))
    if measurements["dark_fraction"] > config.large_dark_fraction:
        issues.append(_issue("large_dark_region", measurements["dark_fraction"], config.large_dark_fraction))
    if measurements["bright_fraction"] > config.large_bright_fraction:
        issues.append(_issue("large_bright_region", measurements["bright_fraction"], config.large_bright_fraction))
    if measurements["contrast_std"] < config.low_contrast_below:
        issues.append(_issue("low_contrast", measurements["contrast_std"], config.low_contrast_below))
    return issues


def status_for(issues: list) -> str:
    if any(i.severity == "serious" for i in issues):
        return "poor_quality"
    return "acceptable_quality" if issues else "good_quality"


def _summary_message(status: str, issues: list) -> str:
    listed = " ".join(i.message for i in issues)
    if status == "good_quality":
        return "The image passed the technical quality checks. You can continue."
    if status == "acceptable_quality":
        return f"The image is usable, with minor issues. {listed} You can continue, or retake the photo for a better result."
    return f"The image quality is too low for analysis. {listed} Please retake the photo or upload a different image."


def assess_image_quality(source, config: QualityConfig | None = None) -> QualityResult:
    """Assess one image (file path, bytes or file-like object). NEVER raises: every problem becomes a result."""
    config = config or QualityConfig()
    try:
        return _assess(source, config)
    except Exception:  # the backend must not crash because of one bad image; the cause goes to the log
        log.exception("unexpected error during image quality assessment")
        return _invalid(config, "assessment_failed", "The image could not be assessed.")


def _assess(source, config: QualityConfig) -> QualityResult:
    data, problem = _read_source(source, config)
    if problem:
        return _invalid(config, *problem)
    size = len(data)
    if size == 0:
        return _invalid(config, "empty_file", "The file is empty.", {"file_size_bytes": 0})
    if size > config.max_bytes:
        return _invalid(config, "file_too_large", f"The file is larger than the {config.max_bytes / 1_048_576:.0f} MB limit.",
                        {"file_size_bytes": size})
    try:     # format, decodability and pixel limit; the minimum side is a quality RULE, not a file error
        checked = validate_image_bytes(data, max_bytes=config.max_bytes, min_side_px=1, max_pixels=config.max_pixels)
    except ImageRejected as exc:
        return _invalid(config, exc.code, exc.message, {"file_size_bytes": size})
    try:
        pre_config = pre.PreprocessConfig(quality_thumb_px=config.thumb_px, dark_level=config.dark_level,
                                          bright_level=config.bright_level)
        rgb, info = pre.load_oriented_rgb(data, pre_config)
        raw = pre.measure_quality(rgb, pre_config)
    except pre.PreprocessError as exc:
        return _invalid(config, exc.code, exc.message, {"file_size_bytes": size})

    measurements = {
        "width": raw["width"], "height": raw["height"], "megapixels": round(raw["width"] * raw["height"] / 1e6, 3),
        "file_size_bytes": size, "content_type": checked.content_type, "orientation_applied": info["orientation_applied"],
        "blur_laplacian_variance": round(raw["blur_laplacian_variance"], 3),
        "brightness_mean": round(raw["brightness_mean"], 2), "contrast_std": round(raw["contrast_std"], 2),
        "dark_fraction": round(raw["fraction_near_black"], 4), "bright_fraction": round(raw["fraction_near_white"], 4),
    }
    issues = decide(measurements, config)
    status = status_for(issues)
    advice = list(dict.fromkeys(ISSUE_CATALOG[i.code][2] for i in issues))
    return QualityResult(
        status=status, valid=True, analysis_allowed=status in ("good_quality", "acceptable_quality"),
        recapture_recommended=status == "poor_quality", issues=[asdict(i) for i in issues], measurements=measurements,
        message=_summary_message(status, issues), advice=advice, rules=_rules(config), limitations=_limitations(config))
