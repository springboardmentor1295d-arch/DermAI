"""Tests for everything that does not need PyTorch (run them with `python -m pytest` inside the ml folder)."""
import io
import json
import math
import os

import numpy as np
import pandas as pd
from PIL import Image

from dermai_ml import preprocessing as prep
from dermai_ml.controls import EarlyStopper, TrainConfig, monitor_mode, plot_history
from dermai_ml.evaluation import (bootstrap_macro_f1_ci, classification_table, compare_runs, most_confused_pairs,
                                  summary_metrics)


def png_bytes(size=(300, 300), mode="RGB", fmt="PNG"):
    im = Image.frombytes(mode, size, os.urandom(size[0] * size[1] * len(mode)))
    buf = io.BytesIO()
    im.save(buf, format=fmt)
    return buf.getvalue()


def rejected(data, **kw):
    try:
        prep.validate_input_image(data, **kw)
    except prep.InvalidImageError as exc:
        return exc.code
    raise AssertionError("expected the image to be rejected")


# ---------- early stopping and configuration ----------
def test_early_stopper_max_mode_tracks_best_and_stops():
    es = EarlyStopper("max", patience=3)
    results = [es.update(s, e) for e, s in enumerate([0.5, 0.6, 0.55, 0.58, 0.59], 1)]
    assert results == [True, True, False, False, False]
    assert es.best == 0.6 and es.best_epoch == 2 and es.bad_epochs == 3 and es.should_stop


def test_early_stopper_resets_patience_on_improvement():
    es = EarlyStopper("max", patience=2)
    es.update(0.5, 1); es.update(0.4, 2)
    assert not es.should_stop
    es.update(0.6, 3)
    assert es.bad_epochs == 0 and not es.should_stop


def test_early_stopper_min_mode_and_min_delta():
    es = EarlyStopper("min", patience=2, min_delta=0.01)
    assert es.update(1.0, 1) is True
    assert es.update(0.995, 2) is False      # better, but by less than min_delta
    assert es.update(0.9, 3) is True


def test_early_stopper_ignores_nan():
    es = EarlyStopper("max", patience=2)
    es.update(0.5, 1)
    assert es.update(float("nan"), 2) is False and es.best == 0.5


def test_monitor_modes_and_config_validation():
    assert monitor_mode("val_macro_f1") == "max" and monitor_mode("val_loss") == "min"
    try:
        TrainConfig(run_name="x", monitor="val_typo")
    except ValueError:
        pass
    else:
        raise AssertionError("a bad monitor name must be rejected")


def test_config_is_json_safe_and_complete():
    cfg = TrainConfig(run_name="r1", use_class_weights=True, lr=5e-4)
    d = json.loads(json.dumps(cfg.to_dict()))
    for key in ("seed", "batch_size", "lr", "optimizer", "max_epochs", "monitor", "early_stop_patience", "scheduler"):
        assert key in d
    assert d["use_class_weights"] is True and d["lr"] == 5e-4


def test_history_plot_is_written(tmp_path):
    history = pd.DataFrame({"epoch": [1, 2, 3], "stage": ["head"] * 3, "lr": [1e-3, 1e-3, 5e-4],
                            "train_loss": [1.5, 1.1, 0.9], "val_loss": [1.4, 1.2, 1.25],
                            "val_macro_f1": [0.3, 0.4, 0.38], "val_balanced_acc": [0.35, 0.42, 0.4]})
    out = tmp_path / "h.png"
    plot_history(history, out, best_epoch=2)
    assert out.exists() and out.stat().st_size > 1000


# ---------- preprocessing ----------
def test_load_and_prepare_gives_fixed_size_rgb_for_all_shapes(tmp_path):
    for size, mode in [((600, 300), "RGB"), ((300, 600), "RGBA"), ((250, 250), "L")]:
        p = tmp_path / f"{size[0]}x{size[1]}_{mode}.png"
        p.write_bytes(png_bytes(size, mode))
        out = prep.load_and_prepare(p)
        assert out.size == (224, 224) and out.mode == "RGB"


def test_padding_keeps_shape_and_uses_black(tmp_path):
    p = tmp_path / "wide.png"
    Image.new("RGB", (400, 200), (200, 120, 90)).save(p)
    out = np.asarray(prep.load_and_prepare(p))
    assert out[0, 112].sum() == 0 and out[223, 112].sum() == 0      # black bars above and below
    assert abs(int(out[112, 112, 0]) - 200) <= 2                   # the picture itself keeps its colour


def test_exif_rotation_is_applied_once(tmp_path):
    im = Image.new("RGB", (300, 100), (10, 10, 10))
    im.paste((255, 0, 0), (0, 0, 60, 100))                          # red block at the left edge
    exif = Image.Exif(); exif[274] = 6                              # "rotate 90 degrees clockwise to display"
    p = tmp_path / "rot.jpg"; im.save(p, exif=exif)
    out = np.asarray(prep.load_and_prepare(p))
    assert out[2:40, 112, 0].mean() > 200 and out[100:220, 112, 0].mean() < 60   # red ends up at the TOP, as displayed


def test_build_cache_and_class_weights(tmp_path):
    paths = []
    for i in range(3):
        p = tmp_path / f"{i}.png"; p.write_bytes(png_bytes((120, 90))); paths.append(str(p))
    cache = prep.build_cache(paths + paths[:1], report_every=0)
    assert set(cache) == set(paths) and all(v.size == (224, 224) for v in cache.values())
    w = prep.class_weights([0, 0, 0, 0, 1, 1, 2], n_classes=3)
    assert w[2] > w[1] > w[0] and math.isclose(w[0], 7 / (3 * 4))
    try:
        prep.class_weights([0, 0, 1], n_classes=3)
    except AssertionError:
        pass
    else:
        raise AssertionError("a class with no training images must be an error")


def test_manifest_loading_and_checks(tmp_path):
    raw = tmp_path / "raw" / "imgs_part_1"; raw.mkdir(parents=True)
    rows = []
    for i, (dx, split) in enumerate([("ACK", "train"), ("BCC", "val"), ("MEL", "test"), ("NEV", "train"), ("SCC", "train"), ("SEK", "train")]):
        name = f"PAT_{i}_1_1.png"; (raw / name).write_bytes(png_bytes((100, 100)))
        rows.append({"img_id": name, "patient_id": f"PAT_{i}", "diagnostic": dx, "split": split, "filepath": "..\\x\\" + name})
    manifest = tmp_path / "m.csv"; pd.DataFrame(rows).to_csv(manifest, index=False)
    df = prep.load_manifest(manifest, tmp_path / "raw")
    assert df["label_idx"].tolist() == [prep.CLASS_TO_IDX[r["diagnostic"]] for r in rows]
    assert all(os.path.exists(p) for p in df["path"])
    bad = pd.DataFrame(rows); bad.loc[0, "patient_id"] = "PAT_1"            # patient 1 now in two splits
    bad.to_csv(manifest, index=False)
    try:
        prep.load_manifest(manifest, tmp_path / "raw")
    except AssertionError as exc:
        assert "leakage" in str(exc)
    else:
        raise AssertionError("a patient in two splits must be detected")


# ---------- inference input validation ----------
def test_valid_inputs_are_accepted_as_bytes_path_and_stream(tmp_path):
    data = png_bytes()
    p = tmp_path / "a.png"; p.write_bytes(data)
    for src in (data, p, str(p), io.BytesIO(data)):
        out = prep.validate_input_image(src)
        assert out.size == (224, 224) and out.mode == "RGB"
    assert prep.validate_input_image(png_bytes(fmt="JPEG")).size == (224, 224)


def test_invalid_inputs_are_rejected_with_codes():
    good = png_bytes()
    assert rejected(b"") == "empty_file"
    assert rejected(b"just some text, not an image" * 20) == "not_an_image"
    assert rejected(good[: len(good) // 2]) == "corrupted_image"
    assert rejected(png_bytes(fmt="GIF")) == "unsupported_format"
    assert rejected(png_bytes((30, 30))) == "image_too_small"
    assert rejected(good, max_bytes=100) == "file_too_large"
    assert rejected(good, max_pixels=1000) == "image_too_large"


# ---------- evaluation ----------
def test_metrics_and_report_on_a_known_example():
    labels = np.array([0, 0, 0, 1, 1, 2, 2, 2, 3, 4, 5, 5])
    preds = np.array([0, 0, 1, 1, 1, 2, 2, 0, 3, 4, 5, 4])
    m = summary_metrics(labels, preds)
    assert math.isclose(m["accuracy"], 9 / 12)
    table = classification_table(labels, preds)
    assert list(table.index[:6]) == prep.CLASSES and table.loc["ACK", "support"] == 3
    assert math.isclose(table.loc["ACK", "recall"], 2 / 3, abs_tol=1e-3)
    pairs = most_confused_pairs(labels, preds)
    assert pairs["count"].max() == 1


def test_class_absent_from_predictions_counts_as_zero_not_error():
    labels = np.array([0, 1, 2, 3, 4, 5]); preds = np.array([0, 0, 0, 0, 0, 0])
    assert summary_metrics(labels, preds)["macro_f1"] < 0.2


def test_bootstrap_interval_contains_point_estimate_and_is_reproducible():
    rng = np.random.default_rng(0)
    labels = rng.integers(0, 6, 300); preds = np.where(rng.random(300) < 0.7, labels, rng.integers(0, 6, 300))
    low, high = bootstrap_macro_f1_ci(labels, preds, n_boot=300)
    point = summary_metrics(labels, preds)["macro_f1"]
    assert low <= point <= high and (low, high) == bootstrap_macro_f1_ci(labels, preds, n_boot=300)


def test_compare_runs_reads_saved_summaries(tmp_path):
    for name, f1 in (("runA", 0.41), ("runB", 0.47)):
        d = tmp_path / name; d.mkdir()
        (d / "config.json").write_text(json.dumps(TrainConfig(run_name=name, use_class_weights=(name == "runB")).to_dict()))
        best = {"loss": 1.1, "acc": 0.6, "macro_f1": f1, "balanced_acc": f1 + 0.02}
        (d / "summary.json").write_text(json.dumps({
            "best_epoch": 4, "epochs_run": 8, "stop_reasons": {"head": "early stopping"}, "best_metrics": best,
            "total_seconds": 600, "seconds_per_epoch": 75, "params_trainable_stage1": 1281606}))
    table = compare_runs([tmp_path / "runA", tmp_path / "runB"])
    assert table["val_macro_f1"].tolist() == [0.41, 0.47] and table["class_weights"].tolist() == [False, True]
