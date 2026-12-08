"""Image validation that does not depend on FastAPI, so it can be tested on its own.

Principle: never trust the file name or the Content-Type header. The only proof that a file is
a usable image is that it decodes.
"""
import hashlib
import io
from dataclasses import dataclass

from PIL import Image, UnidentifiedImageError

ALLOWED_CONTENT_TYPES = ("image/jpeg", "image/png")
# Pillow reports many iPhone JPEGs as "MPO" (a JPEG-based format), so it must be accepted too.
_FORMATS = {"JPEG": ("image/jpeg", ".jpg"), "MPO": ("image/jpeg", ".jpg"), "PNG": ("image/png", ".png")}


class ImageRejected(Exception):
    def __init__(self, status_code: int, code: str, message: str):
        super().__init__(message)
        self.status_code, self.code, self.message = status_code, code, message


@dataclass(frozen=True)
class ValidatedImage:
    data: bytes
    content_type: str
    extension: str
    width: int
    height: int
    size_bytes: int
    sha256: str


def validate_image_bytes(data: bytes, *, max_bytes: int, min_side_px: int, max_pixels: int) -> ValidatedImage:
    if len(data) == 0:
        raise ImageRejected(422, "empty_file", "The uploaded file is empty.")
    if len(data) > max_bytes:
        raise ImageRejected(413, "file_too_large", f"The file is larger than the {max_bytes / 1_048_576:.1f} MB limit.")
    try:
        with Image.open(io.BytesIO(data)) as im:
            fmt = im.format
            if fmt not in _FORMATS:
                raise ImageRejected(415, "unsupported_image_format",
                                    f"Image format '{fmt}' is not supported. Use JPEG or PNG.")
            width, height = im.size
            if width * height > max_pixels:
                raise ImageRejected(422, "image_dimensions_too_large",
                                    f"The image has more than {max_pixels // 1_000_000} megapixels.")
            if min(width, height) < min_side_px:
                raise ImageRejected(422, "image_too_small",
                                    f"The shorter side must be at least {min_side_px} pixels.")
            im.load()  # force a full decode: truncated or corrupted data fails here
    except ImageRejected:
        raise
    except UnidentifiedImageError:
        raise ImageRejected(422, "invalid_image", "The file is not a readable image.")
    except Image.DecompressionBombError:
        raise ImageRejected(422, "image_dimensions_too_large", "The image dimensions are too large.")
    except (OSError, SyntaxError, ValueError, EOFError):
        raise ImageRejected(422, "corrupted_image", "The image file is corrupted or incomplete.")
    content_type, extension = _FORMATS[fmt]
    return ValidatedImage(data=data, content_type=content_type, extension=extension, width=width,
                          height=height, size_bytes=len(data), sha256=hashlib.sha256(data).hexdigest())


def sanitize_filename(name: str | None, max_len: int = 120) -> str | None:
    """Keep only a display-safe base name: no folders, no control characters, bounded length.
    The result is for display; it is never used to build a file path."""
    if not name:
        return None
    base = name.replace("\\", "/").split("/")[-1]
    base = "".join(ch for ch in base if ch.isprintable()).strip()
    return base[:max_len] or None
