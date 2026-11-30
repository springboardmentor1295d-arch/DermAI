
"""Model architectures for DermAI."""

import torch
from torch import nn

from torchvision.models import (
    MobileNet_V3_Small_Weights,
    MobileNet_V3_Large_Weights,
    EfficientNet_B0_Weights,
    mobilenet_v3_small,
    mobilenet_v3_large,
    efficientnet_b0,
)

from dermai.dataset import CLASS_NAMES


def build_model(
    architecture="mobilenet_v3_small",
    pretrained=True,
):
    """Build a six-class DermAI classification model."""

    if architecture == "mobilenet_v3_small":
        weights = (
            MobileNet_V3_Small_Weights.DEFAULT
            if pretrained else None
        )
        model = mobilenet_v3_small(weights=weights)

        input_features = model.classifier[-1].in_features
        model.classifier[-1] = nn.Linear(
            input_features, len(CLASS_NAMES)
        )

    elif architecture == "mobilenet_v3_large":
        weights = (
            MobileNet_V3_Large_Weights.DEFAULT
            if pretrained else None
        )
        model = mobilenet_v3_large(weights=weights)

        input_features = model.classifier[-1].in_features
        model.classifier[-1] = nn.Linear(
            input_features, len(CLASS_NAMES)
        )

    elif architecture == "efficientnet_b0":
        weights = (
            EfficientNet_B0_Weights.DEFAULT
            if pretrained else None
        )
        model = efficientnet_b0(weights=weights)

        input_features = model.classifier[-1].in_features
        model.classifier[-1] = nn.Linear(
            input_features, len(CLASS_NAMES)
        )

    else:
        raise ValueError(
            f"Unsupported architecture: {architecture}"
        )

    return model


def calculate_class_weights(
    labels: list[int],
    num_classes: int = len(CLASS_NAMES),
) -> torch.Tensor:

    if not labels:
        raise ValueError("Training labels cannot be empty.")

    targets = torch.tensor(labels, dtype=torch.long)

    if torch.any(targets < 0) or torch.any(targets >= num_classes):
        raise ValueError("Invalid class index.")

    counts = torch.bincount(
        targets, minlength=num_classes
    ).float()

    if torch.any(counts == 0):
        raise ValueError("Every class must have training examples.")

    weights = counts.rsqrt()
    weights = weights / weights.mean()

    return weights


def build_loss(class_weights: torch.Tensor) -> nn.Module:
    return nn.CrossEntropyLoss(weight=class_weights)
