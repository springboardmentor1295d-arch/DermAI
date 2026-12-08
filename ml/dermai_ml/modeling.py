"""Building the pretrained models and loading saved checkpoints."""
import torch
from torch import nn
from torchvision import models

MODEL_NAMES = ("mobilenet_v3_large", "efficientnet_b0")


def build_model(name: str, num_classes: int, freeze_backbone: bool = True, pretrained: bool = True):
    """Pretrained CNN with a NEW final layer whose size is `num_classes`.

    `num_classes` must come from the class list of the selected dataset, never from an assumption.
    With freeze_backbone=True only the new classification head can learn.
    """
    if name == "mobilenet_v3_large":
        weights = models.MobileNet_V3_Large_Weights.DEFAULT if pretrained else None
        model = models.mobilenet_v3_large(weights=weights)
        model.classifier[3] = nn.Linear(model.classifier[3].in_features, num_classes)
    elif name == "efficientnet_b0":
        weights = models.EfficientNet_B0_Weights.DEFAULT if pretrained else None
        model = models.efficientnet_b0(weights=weights)
        model.classifier[1] = nn.Linear(model.classifier[1].in_features, num_classes)
    else:
        raise ValueError(f"unknown model '{name}'; choose one of {MODEL_NAMES}")
    if freeze_backbone:
        for param in model.features.parameters():
            param.requires_grad = False
    return model


def unfreeze_last_blocks(model, n_blocks: int) -> None:
    """Let the last n blocks of the feature extractor learn too (fine-tuning)."""
    for block in list(model.features)[-n_blocks:]:
        for param in block.parameters():
            param.requires_grad = True


def set_train_mode(model) -> None:
    """model.train(), except a fully frozen backbone stays in eval mode so its BatchNorm statistics do not drift."""
    model.train()
    if not any(p.requires_grad for p in model.features.parameters()):
        model.features.eval()


def count_params(model):
    total = sum(p.numel() for p in model.parameters())
    trainable = sum(p.numel() for p in model.parameters() if p.requires_grad)
    return total, trainable


def read_checkpoint(path, device="cpu") -> dict:
    """Read a checkpoint file written by this project.

    PyTorch 2.6+ only unpickles plain data by default. Checkpoints saved by the first version of
    training.py also contain a TorchVersion object (the library version), so that one harmless type is
    allowed here. Only open checkpoints you created yourself.
    """
    try:
        from torch.serialization import add_safe_globals
        from torch.torch_version import TorchVersion
        add_safe_globals([TorchVersion])
    except (ImportError, AttributeError):
        pass  # older PyTorch: no restriction to work around
    return torch.load(path, map_location=device)


def load_checkpoint(path, device="cpu"):
    """Rebuild the model from a saved checkpoint (no internet needed) and put it in evaluation mode."""
    ckpt = read_checkpoint(path, device)
    model = build_model(ckpt["model_name"], len(ckpt["classes"]), freeze_backbone=False, pretrained=False)
    model.load_state_dict(ckpt["model_state"])
    model.to(device).eval()
    return model, ckpt
