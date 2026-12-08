"""Data preparation that needs NO PyTorch: reading the split manifest, finding images, and the
preprocessing function that training AND inference must share."""
import io
from pathlib import Path

import numpy as np
import pandas as pd
from PIL import Image, ImageOps, UnidentifiedImageError

# The label number of a class is its position in this list. Never reorder it after training a model.
CLASSES = ["ACK", "BCC", "MEL", "NEV", "SCC", "SEK"]
CLASS_TO_IDX = {name: i for i, name in enumerate(CLASSES)}
IMAGE_SIZE = 224
IMAGENET_MEAN = [0.485, 0.456, 0.406]
IMAGENET_STD = [0.229, 0.224, 0.225]

_IMAGE_SUFFIXES = (".png", ".jpg", ".jpeg")
ALLOWED_FORMATS = {"JPEG": "image/jpeg", "MPO": "image/jpeg", "PNG": "image/png"}  # MPO = many iPhone JPEGs


class InvalidImageError(ValueError):
    """Raised when an input image cannot be used. `code` is a short machine-readable reason."""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code, self.message = code, message


def find_images(raw_dir) -> dict:
    """Map file name -> full path for every image under raw_dir (searches sub-folders)."""
    return {p.name: p for p in Path(raw_dir).rglob("*") if p.is_file() and p.suffix.lower() in _IMAGE_SUFFIXES}


def load_manifest(manifest_path, raw_dir, classes=CLASSES) -> pd.DataFrame:
    """Read pad_split_v1.csv, attach each image's real path and a numeric label, and verify everything.

    The images are located by file name under raw_dir, so the notebook/script can run from any folder.
    """
    df = pd.read_csv(manifest_path)
    for col in ("img_id", "patient_id", "diagnostic", "split"):
        assert col in df.columns, f"column '{col}' is missing from {manifest_path}"
    images = find_images(raw_dir)

    def resolve(name):
        name = str(name)
        name = name if name.lower().endswith(_IMAGE_SUFFIXES) else name + ".png"
        return str(images[name]) if name in images else None

    df["path"] = df["img_id"].map(resolve)
    missing = int(df["path"].isna().sum())
    assert missing == 0, f"{missing} image files listed in the manifest were not found under {raw_dir}"

    to_idx = {name: i for i, name in enumerate(classes)}
    df["label_idx"] = df["diagnostic"].map(to_idx)
    assert df["label_idx"].notna().all(), "the manifest contains a diagnosis that is not in the class list"
    df["label_idx"] = df["label_idx"].astype(int)
    assert set(df["split"]) == {"train", "val", "test"}, f"unexpected split names: {sorted(set(df['split']))}"
    assert df["img_id"].is_unique, "duplicate img_id values in the manifest"

    # the split must be patient-level: one patient, one split
    spread = df.groupby("patient_id")["split"].nunique()
    assert (spread == 1).all(), "leakage: a patient appears in more than one split"
    return df


def load_and_prepare(source, size: int = IMAGE_SIZE) -> Image.Image:
    """The ONE preprocessing function (training, evaluation and the web app must all use it).

    1. apply the phone's EXIF rotation note   2. force 3 colour channels (RGB)
    3. shrink to fit a size x size square WITHOUT stretching, filling the rest with black.
    `source` may be a path or a file-like object.
    """
    image = Image.open(source)
    image = ImageOps.exif_transpose(image)
    image = image.convert("RGB")
    return ImageOps.pad(image, (size, size), method=Image.Resampling.BICUBIC, color=(0, 0, 0))


def build_cache(paths, size: int = IMAGE_SIZE, report_every: int = 500) -> dict:
    """Preprocess every image ONCE and keep the small 224x224 versions in memory.

    Decoding large PNG files again in every epoch would dominate the training time on a CPU.
    (2,000 images of 224x224x3 bytes is only about 300 MB.) Augmentation is applied on top of these
    cached images during training, so the cache itself is deterministic and identical for every run.
    """
    cache = {}
    unique = list(dict.fromkeys(paths))
    for k, p in enumerate(unique, 1):
        cache[p] = load_and_prepare(p, size)
        if report_every and (k % report_every == 0 or k == len(unique)):
            print(f"  prepared {k} / {len(unique)} images")
    return cache


def class_weights(label_idx, n_classes: int = len(CLASSES)) -> np.ndarray:
    """weight = total / (n_classes * count). Compute it from TRAINING labels only."""
    counts = np.bincount(np.asarray(label_idx), minlength=n_classes)
    assert (counts > 0).all(), "a class has no training images, so its weight is undefined"
    return len(label_idx) / (n_classes * counts)


def validate_input_image(source, size: int = IMAGE_SIZE, min_side_px: int = 64,
                         max_bytes: int = 20 * 1024 * 1024, max_pixels: int = 50_000_000) -> Image.Image:
    """Check an image that someone sends for prediction and return the preprocessed version.

    Raises InvalidImageError (never returns a half-valid image). The file type is proven by decoding the
    content, not by trusting the file name. `source`: bytes, a path, or a file-like object.
    """
    if isinstance(source, (bytes, bytearray)):
        data = bytes(source)
    elif isinstance(source, (str, Path)):
        data = Path(source).read_bytes()
    else:
        data = source.read()
    if len(data) == 0:
        raise InvalidImageError("empty_file", "The file is empty.")
    if len(data) > max_bytes:
        raise InvalidImageError("file_too_large", "The file is too large.")
    try:
        with Image.open(io.BytesIO(data)) as im:
            if im.format not in ALLOWED_FORMATS:
                raise InvalidImageError("unsupported_format", f"Image format '{im.format}' is not supported. Use JPEG or PNG.")
            width, height = im.size
            if width * height > max_pixels:
                raise InvalidImageError("image_too_large", "The image has too many pixels.")
            if min(width, height) < min_side_px:
                raise InvalidImageError("image_too_small", f"The shorter side must be at least {min_side_px} pixels.")
            im.load()  # force a full decode: truncated or corrupted files fail here
    except InvalidImageError:
        raise
    except UnidentifiedImageError:
        raise InvalidImageError("not_an_image", "The file is not a readable image.")
    except Image.DecompressionBombError:
        raise InvalidImageError("image_too_large", "The image dimensions are too large.")
    except (OSError, SyntaxError, ValueError, EOFError):
        raise InvalidImageError("corrupted_image", "The image file is corrupted or incomplete.")
    return load_and_prepare(io.BytesIO(data), size)
