"""Unit tests for image validation. They need only Pillow (no web framework)."""
import hashlib
import io
import os

from PIL import Image

from app.validation import ImageRejected, validate_image_bytes

LIMITS = dict(max_bytes=1024 * 1024, min_side_px=100, max_pixels=50_000_000)


def make_image(fmt="PNG", size=(300, 300), mode="RGB"):
    """Random-noise image: incompressible, so file sizes are predictable."""
    channels = len(mode)
    im = Image.frombytes(mode, size, os.urandom(size[0] * size[1] * channels))
    buf = io.BytesIO()
    im.save(buf, format=fmt)
    return buf.getvalue()


def rejection(data, **overrides):
    try:
        validate_image_bytes(data, **{**LIMITS, **overrides})
    except ImageRejected as exc:
        return exc
    raise AssertionError("expected the image to be rejected")


def test_valid_png_is_accepted():
    data = make_image("PNG")
    result = validate_image_bytes(data, **LIMITS)
    assert (result.width, result.height) == (300, 300)
    assert result.content_type == "image/png" and result.extension == ".png"
    assert result.sha256 == hashlib.sha256(data).hexdigest()
    assert result.data == data  # the original bytes are kept unchanged


def test_valid_jpeg_is_accepted():
    result = validate_image_bytes(make_image("JPEG"), **LIMITS)
    assert result.content_type == "image/jpeg" and result.extension == ".jpg"


def test_rgba_png_is_accepted():
    assert validate_image_bytes(make_image("PNG", mode="RGBA"), **LIMITS).width == 300


def test_empty_file():
    exc = rejection(b"")
    assert (exc.status_code, exc.code) == (422, "empty_file")


def test_too_large_file():
    exc = rejection(make_image("PNG"), max_bytes=50_000)
    assert (exc.status_code, exc.code) == (413, "file_too_large")


def test_text_is_not_an_image():
    exc = rejection(b"this is just text, not an image" * 50)
    assert (exc.status_code, exc.code) == (422, "invalid_image")


def test_gif_is_unsupported_even_if_valid():
    exc = rejection(make_image("GIF", mode="RGB"))
    assert (exc.status_code, exc.code) == (415, "unsupported_image_format")


def test_truncated_png_is_corrupted():
    data = make_image("PNG")
    exc = rejection(data[: len(data) // 2])
    assert (exc.status_code, exc.code) == (422, "corrupted_image")


def test_truncated_jpeg_is_corrupted():
    data = make_image("JPEG")
    exc = rejection(data[: len(data) // 2])
    assert (exc.status_code, exc.code) == (422, "corrupted_image")


def test_image_too_small():
    exc = rejection(make_image("PNG", size=(60, 400)))
    assert (exc.status_code, exc.code) == (422, "image_too_small")


def test_too_many_pixels():
    exc = rejection(make_image("PNG"), max_pixels=10_000)
    assert (exc.status_code, exc.code) == (422, "image_dimensions_too_large")


def test_sanitize_filename():
    from app.validation import sanitize_filename
    assert sanitize_filename("C:\\Users\\Jane Doe\\mole.jpg") == "mole.jpg"
    assert sanitize_filename("../../etc/passwd") == "passwd"
    assert sanitize_filename("a\x00b\x1fc.png") == "abc.png"
    assert sanitize_filename("x" * 500) == "x" * 120
    assert sanitize_filename("") is None and sanitize_filename(None) is None and sanitize_filename("/") is None
