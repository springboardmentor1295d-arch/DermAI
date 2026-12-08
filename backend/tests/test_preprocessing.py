"""Preprocessing tests. They need only Pillow, NumPy and OpenCV (no web framework)."""
import io
import os

import numpy as np
from PIL import Image

from app.preprocessing import (PreprocessConfig, PreprocessError, assess_quality, load_oriented_rgb,
                               preprocess_image_bytes, to_model_input)


def encode(im, fmt="PNG", **kwargs):
    buf = io.BytesIO()
    im.save(buf, format=fmt, **kwargs)
    return buf.getvalue()


def noise(size=(300, 300)):
    return Image.frombytes("RGB", size, os.urandom(size[0] * size[1] * 3))


def error_code(data):
    try:
        preprocess_image_bytes(data)
    except PreprocessError as exc:
        return exc.code
    raise AssertionError("expected PreprocessError")


# ---- output shape, type, range ----
def test_output_properties_for_square_portrait_landscape():
    for size in [(300, 300), (200, 400), (500, 250), (1000, 1000)]:
        r = preprocess_image_bytes(encode(noise(size)))
        assert r.image.shape == (224, 224, 3) and r.image.dtype == np.uint8
        assert r.output_size == (224, 224) and r.original_size == size
        assert r.version == "pre-0.1.0" and r.parameters["target_size"] == 224


def test_pad_mode_keeps_whole_image_and_pads_black():
    r = preprocess_image_bytes(encode(Image.new("RGB", (400, 200), (200, 200, 200))))
    assert (r.image[0, :, :] == 0).all() and (r.image[-1, :, :] == 0).all()   # black bars top and bottom
    assert (r.image[112, 112] > 150).all()                                    # image content in the middle


def test_center_crop_mode_has_no_padding():
    cfg = PreprocessConfig(resize_mode="center_crop")
    r = preprocess_image_bytes(encode(Image.new("RGB", (400, 200), (200, 200, 200))), cfg)
    assert r.image.min() > 150


def test_png_bytes_equal_the_array():
    r = preprocess_image_bytes(encode(noise()))
    assert np.array_equal(np.asarray(Image.open(io.BytesIO(r.png_bytes)).convert("RGB")), r.image)


def test_is_deterministic():
    data = encode(noise((350, 280)))
    a, b = preprocess_image_bytes(data), preprocess_image_bytes(data)
    assert np.array_equal(a.image, b.image) and a.png_bytes == b.png_bytes


# ---- orientation ----
def _exif_jpeg(orientation, size=(300, 200)):
    im = Image.new("RGB", size, (128, 128, 128))
    im.paste((255, 0, 0), (0, 0, 20, 20))        # red marker at the STORED top-left corner
    exif = Image.Exif()
    exif[0x0112] = orientation
    return encode(im, "JPEG", exif=exif, quality=95)


def test_exif_orientation_6_rotates_and_moves_marker_to_top_right():
    rgb, info = load_oriented_rgb(_exif_jpeg(6))
    assert info["original_size"] == (300, 200) and info["oriented_size"] == (200, 300)
    assert info["exif_orientation"] == 6 and info["orientation_applied"] is True
    r, g, b = rgb.getpixel((rgb.width - 8, 8))   # EXIF 6 = rotate 90 degrees clockwise: top-left -> top-right
    assert r > 200 and g < 80 and b < 80


def test_no_exif_leaves_orientation_alone():
    rgb, info = load_oriented_rgb(encode(Image.new("RGB", (300, 200), (10, 20, 30))))
    assert info["exif_orientation"] is None and info["orientation_applied"] is False and rgb.size == (300, 200)


def test_orientation_is_not_applied_twice():
    first = preprocess_image_bytes(_exif_jpeg(6))
    second = preprocess_image_bytes(first.png_bytes)  # feed the output back in
    assert second.orientation_applied is False and second.oriented_size == first.output_size


# ---- colour ----
def test_rgb_channel_order_is_not_swapped():
    r = preprocess_image_bytes(encode(Image.new("RGB", (300, 300), (255, 0, 0))))
    px = r.image[112, 112]
    assert px[0] > 250 and px[2] < 5  # red stays in channel 0


def test_grayscale_becomes_three_equal_channels():
    r = preprocess_image_bytes(encode(Image.new("L", (300, 300), 90)))
    assert r.image.shape[2] == 3
    assert (r.image[..., 0] == r.image[..., 1]).all() and (r.image[..., 1] == r.image[..., 2]).all()


def test_transparent_pixels_are_composited_onto_white():
    r = preprocess_image_bytes(encode(Image.new("RGBA", (300, 300), (255, 0, 0, 0))))
    assert (r.image[112, 112] > 250).all()


def test_opaque_rgba_keeps_its_colour():
    r = preprocess_image_bytes(encode(Image.new("RGBA", (300, 300), (0, 200, 0, 255))))
    px = r.image[112, 112]
    assert px[1] > 190 and px[0] < 10


# ---- normalization ----
def test_normalization_range_dtype_and_single_application():
    arr = preprocess_image_bytes(encode(Image.new("RGB", (300, 300), (255, 255, 255)))).image
    x = to_model_input(arr)
    assert x.dtype == np.float32 and x.shape == (224, 224, 3)
    assert x.min() >= 0.0 and x.max() <= 1.0 and abs(float(x[112, 112, 0]) - 1.0) < 1e-6
    try:
        to_model_input(x)  # already normalized: must be refused
    except ValueError:
        pass
    else:
        raise AssertionError("second normalization should be refused")


# ---- quality ----
def test_small_image_is_rejected_by_quality():
    r = preprocess_image_bytes(encode(noise((100, 100))))
    assert r.quality.status == "reject" and "below the minimum" in r.quality.reasons[0]


def test_default_quality_measures_but_does_not_judge():
    r = preprocess_image_bytes(encode(Image.new("RGB", (300, 300), (5, 5, 5))))  # very dark and flat
    assert r.quality.status == "pass"
    assert any("not calibrated" in n for n in r.quality.notes)
    assert r.quality.measurements["brightness_mean"] < 10


def test_thresholds_produce_warnings_with_reasons():
    cfg = PreprocessConfig(blur_warn_below=50.0, brightness_warn_below=40.0, contrast_warn_below=15.0)
    r = preprocess_image_bytes(encode(Image.new("RGB", (300, 300), (5, 5, 5))), cfg)
    assert r.quality.status == "warning"
    text = " ".join(r.quality.reasons)
    assert "blurry" in text and "too dark" in text and "low contrast" in text


def test_sharp_noise_scores_higher_blur_than_flat_image():
    sharp = assess_quality(noise(), PreprocessConfig()).measurements["blur_laplacian_variance"]
    flat = assess_quality(Image.new("RGB", (300, 300), (120, 120, 120)), PreprocessConfig()).measurements["blur_laplacian_variance"]
    assert sharp > 1000 and flat < 1e-6


# ---- invalid input ----
def test_invalid_inputs_give_meaningful_errors():
    good = encode(noise())
    assert error_code(b"") == "invalid_image"
    assert error_code(b"just some text" * 20) == "invalid_image"
    assert error_code(good[: len(good) // 2]) == "corrupted_image"
    assert error_code(encode(Image.new("RGB", (300, 300)), "GIF")) == "unsupported_image_format"


def test_unknown_resize_mode_is_rejected():
    try:
        preprocess_image_bytes(encode(noise()), PreprocessConfig(resize_mode="stretch"))
    except ValueError:
        pass
    else:
        raise AssertionError("expected ValueError")
