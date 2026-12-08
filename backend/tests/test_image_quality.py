"""Tests for the image-quality module. They need only Pillow, NumPy and OpenCV (no web framework)."""
import io
import json
import os
from dataclasses import replace

import numpy as np
from PIL import Image, ImageFilter

from app.image_quality import (ISSUE_CATALOG, QUALITY_RULES_VERSION, STATUSES, QualityConfig, assess_image_quality,
                               decide, status_for)

CFG = QualityConfig()          # default (provisional) thresholds


def encode(im, fmt="PNG", **kw):
    buf = io.BytesIO()
    im.save(buf, format=fmt, **kw)
    return buf.getvalue()


def noise(size=(300, 300), low=0, high=255):
    """Random texture whose grey values lie in [low, high]: sharp, and with controllable brightness/contrast."""
    arr = np.random.default_rng(1).integers(low, high + 1, (size[1], size[0], 3), dtype=np.uint8)
    return Image.fromarray(arr, "RGB")


def codes(result):
    return [i["code"] for i in result.issues]


# ---------------- the four statuses on constructed images ----------------
def test_sharp_well_exposed_image_is_good():
    r = assess_image_quality(encode(noise()), CFG)
    assert r.status == "good_quality" and r.valid and r.analysis_allowed and not r.recapture_recommended
    assert r.issues == [] and "can continue" in r.message


def test_blurred_image_is_poor_with_blur_issue():
    blurred = noise().filter(ImageFilter.GaussianBlur(8))
    r = assess_image_quality(encode(blurred), CFG)
    assert r.status == "poor_quality" and "possible_blur" in codes(r)
    assert r.recapture_recommended and not r.analysis_allowed and r.advice


def test_dark_image_is_poor_underexposed():
    r = assess_image_quality(encode(noise(low=0, high=40)), CFG)
    assert r.status == "poor_quality" and "possible_underexposure" in codes(r)
    assert r.measurements["brightness_mean"] < CFG.underexposed_below


def test_bright_image_is_poor_overexposed():
    r = assess_image_quality(encode(noise(low=215, high=255)), CFG)
    assert r.status == "poor_quality" and "possible_overexposure" in codes(r)


def test_low_resolution_is_poor():
    r = assess_image_quality(encode(noise((150, 150))), CFG)
    assert r.status == "poor_quality" and "low_resolution" in codes(r)
    assert (r.measurements["width"], r.measurements["height"]) == (150, 150)


def test_large_dark_region_alone_is_only_acceptable():
    im = noise()
    im.paste((0, 0, 0), (0, 0, 180, 300))               # 60 % of the image is pure black, the rest is sharp texture
    r = assess_image_quality(encode(im), CFG)
    assert codes(r) == ["large_dark_region"] and r.status == "acceptable_quality"
    assert r.analysis_allowed and not r.recapture_recommended and "minor issues" in r.message


def test_low_contrast_alone_is_acceptable():
    r = assess_image_quality(encode(noise(low=120, high=135)), CFG)
    assert codes(r) == ["low_contrast"] and r.status == "acceptable_quality"


def test_several_issues_are_all_recorded():
    r = assess_image_quality(encode(noise((150, 150), 0, 40)), CFG)         # small AND dark (AND contrast is fine)
    assert {"low_resolution", "possible_underexposure"} <= set(codes(r))
    assert r.status == "poor_quality"


# ---------------- invalid input never crashes ----------------
def test_missing_file_directory_and_odd_inputs(tmp_path):
    assert assess_image_quality(tmp_path / "nope.png", CFG).issues[0]["code"] == "file_not_found"
    assert assess_image_quality(str(tmp_path), CFG).issues[0]["code"] == "not_a_file"
    assert assess_image_quality(12345, CFG).issues[0]["code"] == "unsupported_input"


def test_empty_text_truncated_and_unsupported_files():
    good = encode(noise())
    cases = {b"": "empty_file", b"hello, this is not an image" * 10: "invalid_image",
             good[: len(good) // 2]: "corrupted_image", encode(noise(), "GIF"): "unsupported_image_format"}
    for data, expected in cases.items():
        r = assess_image_quality(data, CFG)
        assert r.status == "invalid" and not r.valid and r.recapture_recommended and not r.analysis_allowed
        assert codes(r) == [expected], (expected, codes(r))
        assert r.message.startswith("The file cannot be used")


def test_limits_make_a_file_invalid():
    data = encode(noise())
    assert codes(assess_image_quality(data, replace(CFG, max_bytes=1000))) == ["file_too_large"]
    assert codes(assess_image_quality(data, replace(CFG, max_pixels=1000))) == ["image_dimensions_too_large"]


def test_path_and_file_like_inputs_give_the_same_result(tmp_path):
    data = encode(noise())
    p = tmp_path / "a.png"; p.write_bytes(data)
    a, b, c = (assess_image_quality(x, CFG).to_dict() for x in (p, str(p), io.BytesIO(data)))
    d = assess_image_quality(data, CFG).to_dict()
    assert a == b == c == d


def test_random_garbage_never_raises():
    rng = np.random.default_rng(0)
    for n in (1, 2, 8, 64, 500, 4000):
        r = assess_image_quality(rng.integers(0, 256, n, dtype=np.uint8).tobytes(), CFG)
        assert r.status == "invalid"


def test_unexpected_internal_error_becomes_an_invalid_result(monkeypatch):
    import app.image_quality as iq
    monkeypatch.setattr(iq, "decide", lambda *a, **k: 1 / 0)
    r = assess_image_quality(encode(noise()), CFG)
    assert r.status == "invalid" and codes(r) == ["assessment_failed"]


# ---------------- orientation, measurements ----------------
def test_exif_orientation_is_applied_before_measuring():
    exif = Image.Exif(); exif[274] = 6                    # stored landscape, displayed portrait
    data = encode(noise((300, 100)), "JPEG", exif=exif)
    m = assess_image_quality(data, CFG).measurements
    assert (m["width"], m["height"]) == (100, 300) and m["orientation_applied"] is True


def test_blur_score_does_not_depend_on_resolution():
    small = noise((512, 512)).filter(ImageFilter.GaussianBlur(1.0))
    big = small.resize((2048, 2048), Image.Resampling.BICUBIC)
    a = assess_image_quality(encode(small), CFG).measurements["blur_laplacian_variance"]
    b = assess_image_quality(encode(big), CFG).measurements["blur_laplacian_variance"]
    assert abs(a - b) / max(a, b) < 0.25                   # measured on a fixed-size copy, so scores are comparable


def test_measurements_are_present_and_plausible():
    m = assess_image_quality(encode(noise()), CFG).measurements
    for key in ("width", "height", "megapixels", "file_size_bytes", "content_type", "blur_laplacian_variance",
                "brightness_mean", "contrast_std", "dark_fraction", "bright_fraction"):
        assert key in m
    assert 100 < m["brightness_mean"] < 155 and 0 <= m["dark_fraction"] <= 1 and m["content_type"] == "image/png"


# ---------------- decision rules ----------------
def measure(**over):
    base = {"width": 1000, "height": 1000, "blur_laplacian_variance": 200.0, "brightness_mean": 120.0,
            "contrast_std": 50.0, "dark_fraction": 0.0, "bright_fraction": 0.0}
    return {**base, **over}


def test_rules_use_strict_comparisons_at_the_boundary():
    assert decide(measure(blur_laplacian_variance=CFG.blur_poor_below), CFG)[0].code == "slightly_soft"   # equal is not "poor"
    assert [i.code for i in decide(measure(blur_laplacian_variance=CFG.blur_warn_below), CFG)] == []
    assert decide(measure(width=CFG.min_side_px, height=CFG.min_side_px), CFG) == []
    assert [i.code for i in decide(measure(brightness_mean=CFG.underexposed_below), CFG)] == []
    assert [i.code for i in decide(measure(brightness_mean=CFG.overexposed_above), CFG)] == []


def test_slightly_soft_is_minor_and_blur_is_serious():
    soft = decide(measure(blur_laplacian_variance=30.0), CFG)
    assert [(i.code, i.severity) for i in soft] == [("slightly_soft", "minor")] and status_for(soft) == "acceptable_quality"
    hard = decide(measure(blur_laplacian_variance=5.0), CFG)
    assert [(i.code, i.severity) for i in hard] == [("possible_blur", "serious")] and status_for(hard) == "poor_quality"


def test_status_priority_serious_beats_minor_beats_none():
    assert status_for([]) == "good_quality"
    issues = decide(measure(contrast_std=5.0, blur_laplacian_variance=2.0), CFG)
    assert {i.code for i in issues} == {"low_contrast", "possible_blur"} and status_for(issues) == "poor_quality"


def test_thresholds_are_configurable_and_change_the_decision():
    data = encode(noise().filter(ImageFilter.GaussianBlur(2)))
    default = assess_image_quality(data, CFG)
    blur = default.measurements["blur_laplacian_variance"]
    lenient = assess_image_quality(data, replace(CFG, blur_poor_below=blur / 4, blur_warn_below=blur / 2))
    strict = assess_image_quality(data, replace(CFG, blur_poor_below=blur * 2, blur_warn_below=blur * 4))
    assert "possible_blur" not in codes(lenient) and "possible_blur" in codes(strict)
    assert lenient.rules["thresholds"]["blur_poor_below"] == blur / 4     # the thresholds used are reported back


def test_config_validation_and_environment_overrides():
    cfg = QualityConfig.from_env(environ={"DERMAI_QUALITY_BLUR_POOR_BELOW": "25", "DERMAI_QUALITY_DARK_LEVEL": "12",
                                          "DERMAI_QUALITY_THRESHOLDS_CALIBRATED": "true"})
    assert cfg.blur_poor_below == 25.0 and cfg.dark_level == 12 and cfg.thresholds_calibrated is True
    assert QualityConfig.from_env(environ={}) == QualityConfig()
    for bad in ({"DERMAI_QUALITY_BLUR_POOR_BELOW": "abc"}, {"DERMAI_QUALITY_BLUR_POOR_BELOW": "50"},
                {"DERMAI_QUALITY_UNDEREXPOSED_BELOW": "230"}, {"DERMAI_QUALITY_LARGE_DARK_FRACTION": "1.5"}):
        try:
            QualityConfig.from_env(environ=bad)
        except ValueError:
            continue
        raise AssertionError(f"{bad} should have been rejected")


# ---------------- the result is a clean contract ----------------
def test_result_is_json_safe_consistent_and_never_a_diagnosis():
    for data in (encode(noise()), encode(noise((150, 150))), b"", encode(noise(low=0, high=30))):
        r = assess_image_quality(data, CFG)
        d = json.loads(json.dumps(r.to_dict()))
        assert d["status"] in STATUSES and d["rules"]["version"] == QUALITY_RULES_VERSION
        assert d["analysis_allowed"] == (d["status"] in ("good_quality", "acceptable_quality"))
        assert d["recapture_recommended"] == (d["status"] in ("poor_quality", "invalid"))
        assert d["message"] and d["limitations"] and d["rules"]["thresholds_calibrated"] is False
        text = json.dumps(d).lower()
        assert not any(w in text for w in ("melanoma", "benign", "malignant", "diagnos", "cancer")) or "never predicts a disease" in text
        assert set(d) == {"status", "valid", "analysis_allowed", "recapture_recommended", "issues", "measurements",
                          "message", "advice", "rules", "limitations"}


def test_every_issue_has_severity_message_and_advice():
    for code, (severity, template, advice) in ISSUE_CATALOG.items():
        assert severity in ("serious", "minor") and "{value" in template and advice


def test_assessment_is_deterministic():
    data = encode(noise())
    assert assess_image_quality(data, CFG).to_dict() == assess_image_quality(data, CFG).to_dict()
