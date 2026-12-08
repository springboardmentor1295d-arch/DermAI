"""Training controls that need NO PyTorch: the experiment configuration, early stopping, and the
history table / plot. Keeping them separate makes them easy to test and to read."""
import json
import math
from dataclasses import asdict, dataclass
from pathlib import Path

import matplotlib.pyplot as plt
import pandas as pd

HIGHER_IS_BETTER = {"val_macro_f1", "val_balanced_acc", "val_acc"}
LOWER_IS_BETTER = {"val_loss"}


def monitor_mode(monitor: str) -> str:
    if monitor in HIGHER_IS_BETTER:
        return "max"
    if monitor in LOWER_IS_BETTER:
        return "min"
    raise ValueError(f"unknown monitor '{monitor}'; use one of {sorted(HIGHER_IS_BETTER | LOWER_IS_BETTER)}")


@dataclass
class TrainConfig:
    """Everything that defines one training run. It is saved next to the checkpoint (config.json)."""
    run_name: str
    model_name: str = "mobilenet_v3_large"   # or "efficientnet_b0"
    seed: int = 42
    image_size: int = 224
    batch_size: int = 32
    optimizer: str = "adamw"
    lr: float = 1e-3                          # learning rate for the new classification head
    weight_decay: float = 1e-4
    max_epochs: int = 10
    use_class_weights: bool = False           # class-weighted cross-entropy (training loss only)
    monitor: str = "val_macro_f1"             # criterion that picks the best checkpoint
    early_stop_patience: int = 4              # stop after this many epochs without improvement
    early_stop_min_delta: float = 0.0         # smallest change that counts as an improvement
    scheduler: str = "plateau"                # ReduceLROnPlateau on the monitored metric
    scheduler_factor: float = 0.5
    scheduler_patience: int = 1
    min_lr: float = 1e-6
    fine_tune_blocks: int = 0                 # 0 = head only; n > 0 = then unfreeze the last n backbone blocks
    fine_tune_lr: float = 1e-4
    fine_tune_max_epochs: int = 5

    def __post_init__(self):
        monitor_mode(self.monitor)  # fail early on a typo

    def to_dict(self) -> dict:
        return json.loads(json.dumps(asdict(self)))  # plain JSON-safe types only


class EarlyStopper:
    """Tracks the best score seen. `update()` returns True when the score is a new best.
    `should_stop` becomes True after `patience` epochs in a row without a new best."""

    def __init__(self, mode: str, patience: int, min_delta: float = 0.0):
        assert mode in ("max", "min")
        self.mode, self.patience, self.min_delta = mode, patience, min_delta
        self.best = None
        self.best_epoch = None
        self.bad_epochs = 0

    def _improved(self, score: float) -> bool:
        if score is None or (isinstance(score, float) and math.isnan(score)):
            return False
        if self.best is None:
            return True
        if self.mode == "max":
            return score > self.best + self.min_delta
        return score < self.best - self.min_delta

    def update(self, score: float, epoch: int) -> bool:
        if self._improved(score):
            self.best, self.best_epoch, self.bad_epochs = score, epoch, 0
            return True
        self.bad_epochs += 1
        return False

    @property
    def should_stop(self) -> bool:
        return self.bad_epochs >= self.patience


def save_json(obj, path) -> None:
    Path(path).write_text(json.dumps(obj, indent=2), encoding="utf-8")


def plot_history(history: pd.DataFrame, path=None, best_epoch=None):
    """Loss curves, validation metrics and learning rate per epoch. The best epoch is marked."""
    fig, axes = plt.subplots(1, 3, figsize=(16, 4))
    axes[0].plot(history["epoch"], history["train_loss"], marker="o", label="train loss")
    axes[0].plot(history["epoch"], history["val_loss"], marker="o", label="validation loss (unweighted)")
    axes[0].set_title("Loss per epoch"); axes[0].set_xlabel("epoch"); axes[0].legend()
    axes[1].plot(history["epoch"], history["val_macro_f1"], marker="o", label="validation macro-F1")
    axes[1].plot(history["epoch"], history["val_balanced_acc"], marker="o", label="validation balanced accuracy")
    axes[1].set_title("Validation metrics"); axes[1].set_xlabel("epoch"); axes[1].set_ylim(0, 1); axes[1].legend()
    axes[2].semilogy(history["epoch"], history["lr"], marker="o")
    axes[2].set_title("Learning rate"); axes[2].set_xlabel("epoch")
    if "stage" in history.columns and history["stage"].nunique() > 1:
        first_ft = history.loc[history["stage"] != history["stage"].iloc[0], "epoch"].min()
        for ax in axes:
            ax.axvline(first_ft - 0.5, color="gray", linestyle=":", label=None)
    if best_epoch is not None:
        for ax in axes:
            ax.axvline(best_epoch, color="green", linestyle="--", alpha=0.7)
        axes[0].text(best_epoch, axes[0].get_ylim()[1], " best", color="green", va="top")
    fig.tight_layout()
    if path is not None:
        fig.savefig(path, dpi=150)
    return fig
