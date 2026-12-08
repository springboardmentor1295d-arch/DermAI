"""Confidence calibration analysis and Temperature Scaling for DermAI.

Evaluates whether the model's confidence scores accurately reflect empirical accuracy
using Expected Calibration Error (ECE), Reliability Diagrams, and Temperature Scaling.
"""
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple, Union
import matplotlib.pyplot as plt
import numpy as np
from scipy.optimize import minimize
import torch
import torch.nn.functional as F


def compute_calibration_curve(
    confidences: np.ndarray,
    accuracies: np.ndarray,
    n_bins: int = 10
) -> Dict[str, Union[np.ndarray, float]]:
    """Compute calibration curve, ECE and MCE across equal-width confidence bins."""
    bin_edges = np.linspace(0.0, 1.0, n_bins + 1)
    bin_accs = []
    bin_confs = []
    bin_counts = []

    for i in range(n_bins):
        low, high = bin_edges[i], bin_edges[i + 1]
        mask = (confidences >= low) & (confidences < high) if i < n_bins - 1 else (confidences >= low) & (confidences <= high)
        count = int(np.sum(mask))
        bin_counts.append(count)
        if count > 0:
            bin_accs.append(float(np.mean(accuracies[mask])))
            bin_confs.append(float(np.mean(confidences[mask])))
        else:
            bin_accs.append(0.0)
            bin_confs.append((low + high) / 2.0)

    bin_counts_arr = np.array(bin_counts)
    bin_accs_arr = np.array(bin_accs)
    bin_confs_arr = np.array(bin_confs)
    total_samples = len(confidences)

    non_empty = bin_counts_arr > 0
    if np.any(non_empty):
        ece = float(np.sum(bin_counts_arr[non_empty] * np.abs(bin_accs_arr[non_empty] - bin_confs_arr[non_empty])) / total_samples)
        mce = float(np.max(np.abs(bin_accs_arr[non_empty] - bin_confs_arr[non_empty])))
    else:
        ece, mce = 0.0, 0.0

    return {
        "bin_edges": bin_edges,
        "bin_accuracies": bin_accs_arr,
        "bin_confidences": bin_confs_arr,
        "bin_counts": bin_counts_arr,
        "ece": round(ece, 4),
        "mce": round(mce, 4),
    }


class TemperatureScaler:
    """Post-processing temperature scaler to optimize softmax calibration without changing accuracy."""

    def __init__(self):
        self.temperature: float = 1.0

    def fit(self, logits: np.ndarray, labels: np.ndarray) -> float:
        """Fit temperature parameter T on validation set logits using NLL minimization."""
        labels_arr = np.asarray(labels)

        def nll_objective(t_val):
            temp = float(t_val[0])
            if temp <= 0:
                return 1e9
            scaled = logits / temp
            # Stable log-softmax
            max_logits = np.max(scaled, axis=1, keepdims=True)
            log_sum_exp = max_logits + np.log(np.sum(np.exp(scaled - max_logits), axis=1, keepdims=True))
            log_probs = scaled - log_sum_exp
            nll = -np.mean(log_probs[np.arange(len(labels_arr)), labels_arr])
            return nll

        res = minimize(nll_objective, x0=[1.0], bounds=[(0.05, 10.0)], method="L-BFGS-B")
        self.temperature = float(res.x[0])
        return self.temperature

    def scale_probabilities(self, logits: np.ndarray) -> np.ndarray:
        scaled = logits / self.temperature
        exp_logits = np.exp(scaled - np.max(scaled, axis=1, keepdims=True))
        return exp_logits / np.sum(exp_logits, axis=1, keepdims=True)


def plot_reliability_diagram(
    calib_uncal: Dict[str, Any],
    calib_cal: Optional[Dict[str, Any]] = None,
    title: str = "DermAI Model Reliability Diagram",
    save_path: Optional[Union[str, Path]] = None,
):
    """Plot reliability diagram comparing uncalibrated vs temperature-calibrated predictions."""
    fig, (ax_rel, ax_hist) = plt.subplots(2, 1, figsize=(7, 7), gridspec_kw={"height_ratios": [3, 1]}, sharex=True)

    # Reference diagonal (perfect calibration)
    ax_rel.plot([0, 1], [0, 1], "k--", label="Perfect Calibration", alpha=0.7)

    # Uncalibrated curve
    confs_u = calib_uncal["bin_confidences"]
    accs_u = calib_uncal["bin_accuracies"]
    counts_u = calib_uncal["bin_counts"]
    valid_u = counts_u > 0

    ax_rel.plot(confs_u[valid_u], accs_u[valid_u], "s-", color="#d9534f", label=f"Uncalibrated (ECE={calib_uncal['ece']:.3f})", lw=2)

    # Calibrated curve
    if calib_cal is not None:
        confs_c = calib_cal["bin_confidences"]
        accs_c = calib_cal["bin_accuracies"]
        counts_c = calib_cal["bin_counts"]
        valid_c = counts_c > 0
        ax_rel.plot(confs_c[valid_c], accs_c[valid_c], "o-", color="#0275d8", label=f"Calibrated (ECE={calib_cal['ece']:.3f})", lw=2)

    ax_rel.set_ylabel("Empirical Accuracy", fontsize=11)
    ax_rel.set_ylim([-0.05, 1.05])
    ax_rel.set_title(title, fontsize=12, fontweight="bold")
    ax_rel.legend(loc="upper left", frameon=True)
    ax_rel.grid(True, linestyle=":", alpha=0.6)

    # Histogram of confidence counts
    edges = calib_uncal["bin_edges"]
    centers = (edges[:-1] + edges[1:]) / 2
    widths = np.diff(edges) * 0.4
    ax_hist.bar(centers - widths / 2, counts_u, width=widths, color="#d9534f", alpha=0.7, label="Uncalibrated")
    if calib_cal is not None:
        ax_hist.bar(centers + widths / 2, calib_cal["bin_counts"], width=widths, color="#0275d8", alpha=0.7, label="Calibrated")
    ax_hist.set_xlabel("Confidence", fontsize=11)
    ax_hist.set_ylabel("Count", fontsize=10)
    ax_hist.grid(True, linestyle=":", alpha=0.6)

    plt.tight_layout()
    if save_path:
        Path(save_path).parent.mkdir(parents=True, exist_ok=True)
        plt.savefig(save_path, dpi=200, bbox_inches="tight")
        plt.close()
    else:
        plt.show()
