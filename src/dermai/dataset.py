
"""PAD-UFES-20 dataset loader for DermAI model training."""

from pathlib import Path

import pandas as pd
from PIL import Image, ImageOps
from torch.utils.data import Dataset
from torchvision import transforms


IMAGE_SIZE = 224

# Keep the label order fixed across training, validation, and testing.
CLASS_NAMES = ["ACK", "BCC", "MEL", "NEV", "SCC", "SEK"]
CLASS_TO_INDEX = {name: index for index, name in enumerate(CLASS_NAMES)}

# ImageNet normalization is appropriate for ImageNet-pretrained MobileNetV3.
IMAGENET_MEAN = (0.485, 0.456, 0.406)
IMAGENET_STD = (0.229, 0.224, 0.225)

# Mild augmentation is applied to training images only.
TRAIN_TRANSFORM = transforms.Compose([
    transforms.Resize((IMAGE_SIZE, IMAGE_SIZE)),
    transforms.RandomHorizontalFlip(p=0.5),
    transforms.RandomVerticalFlip(p=0.2),
    transforms.RandomRotation(degrees=15),
    transforms.ColorJitter(
        brightness=0.10,
        contrast=0.10,
        saturation=0.05,
        hue=0.02,
    ),
    transforms.ToTensor(),
    transforms.Normalize(IMAGENET_MEAN, IMAGENET_STD),
])

# Validation and test images must not receive random augmentation.
EVAL_TRANSFORM = transforms.Compose([
    transforms.Resize((IMAGE_SIZE, IMAGE_SIZE)),
    transforms.ToTensor(),
    transforms.Normalize(IMAGENET_MEAN, IMAGENET_STD),
])


class PADUFESDataset(Dataset):
    """Load PAD-UFES-20 images according to the existing patient-level split."""

    def __init__(
        self,
        image_root: str | Path,
        split_csv: str | Path,
        split: str,
        transform=None,
        status_filter: str | None = None,
    ):
        if split not in {"train", "val", "validation", "test"}:
            raise ValueError(
        "split must be 'train', 'val', 'validation', or 'test'."
    )

        csv_split = "validation" if split == "val" else split

        self.image_root = Path(image_root)
        split_csv = Path(split_csv)

        if not self.image_root.is_dir():
            raise FileNotFoundError(
                f"Image directory not found: {self.image_root}"
            )
        if not split_csv.is_file():
            raise FileNotFoundError(f"Split CSV not found: {split_csv}")

        metadata = pd.read_csv(split_csv)
                # Optional filtering for experimental dataset manifests.
        # Existing scripts remain unchanged when status_filter=None.
        if status_filter is not None:
            if "experimental_status" not in metadata.columns:
                raise ValueError(
                    "status_filter was provided, but the CSV "
                    "does not contain 'experimental_status'."
                )

            metadata = metadata.loc[
                metadata["experimental_status"] == status_filter
            ].copy()

        required_columns = {"img_id", "diagnostic", "split"}
        missing_columns = required_columns - set(metadata.columns)
        if missing_columns:
            raise ValueError(
                f"Split CSV is missing columns: {sorted(missing_columns)}"
            )

        metadata = metadata.loc[metadata["split"] == csv_split].copy()
        if metadata.empty:
            raise ValueError(f"No rows found for split '{split}'.")

        metadata["img_id"] = metadata["img_id"].astype(str)
        metadata["diagnostic"] = metadata["diagnostic"].astype(str)

        unknown_labels = sorted(
            set(metadata["diagnostic"]) - set(CLASS_NAMES)
        )
        if unknown_labels:
            raise ValueError(f"Unknown diagnostic labels: {unknown_labels}")

        # Build a filename index once instead of repeatedly searching folders.
        image_paths = {}
        for path in self.image_root.rglob("*"):
            if path.is_file() and path.suffix.lower() in {
                ".png", ".jpg", ".jpeg"
            }:
                if path.name in image_paths:
                    raise ValueError(
                        f"Duplicate image filename found: {path.name}"
                    )
                image_paths[path.name] = path

        missing_images = [
            name for name in metadata["img_id"]
            if name not in image_paths
        ]
        if missing_images:
            raise FileNotFoundError(
                f"{len(missing_images)} images are missing. "
                f"Examples: {missing_images[:5]}"
            )

        self.records = [
            (
                image_paths[row.img_id],
                CLASS_TO_INDEX[row.diagnostic],
                row.img_id,
                row.diagnostic,
            )
            for row in metadata.itertuples(index=False)
        ]

        self.transform = transform or (
            TRAIN_TRANSFORM if split == "train" else EVAL_TRANSFORM
        )

    def __len__(self):
        return len(self.records)

    def __getitem__(self, index):
        path, label, img_id, diagnostic = self.records[index]

        try:
            with Image.open(path) as image:
                image = ImageOps.exif_transpose(image).convert("RGB")
                image_tensor = self.transform(image)
        except (OSError, ValueError) as exc:
            raise RuntimeError(
                f"Could not load image {img_id}: {exc}"
            ) from exc

        return image_tensor, label
