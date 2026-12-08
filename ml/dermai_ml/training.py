"""The controlled training loop: per-epoch history, early stopping, learning-rate scheduler and
checkpoint selection by a documented validation criterion.

Design rules that make an experiment trustworthy:
  * run_experiment() receives ONLY training and validation data. The test set cannot leak in.
  * The best checkpoint is chosen by cfg.monitor on the VALIDATION set and saved the moment it is reached,
    so later, worse epochs can never overwrite it.
  * Validation loss is always plain (unweighted) cross-entropy, so runs with and without class weights are comparable.
  * Everything needed to repeat the run (config, seed, versions) is written next to the checkpoint.
"""
import platform
import random
import shutil
import time
from pathlib import Path

import numpy as np
import matplotlib.pyplot as plt
import pandas as pd
import torch
from sklearn.metrics import balanced_accuracy_score, f1_score
from torch import nn

from . import preprocessing as prep
from .controls import EarlyStopper, TrainConfig, monitor_mode, plot_history, save_json
from .data import make_eval_loader, make_train_val_loaders
from .modeling import (build_model, count_params, load_checkpoint, read_checkpoint, set_train_mode,
                       unfreeze_last_blocks)


def seed_everything(seed: int) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(seed)


def get_device():
    return torch.device("cuda" if torch.cuda.is_available() else "cpu")


def train_one_epoch(model, loader, optimizer, loss_fn, device):
    set_train_mode(model)
    total_loss, correct, seen = 0.0, 0, 0
    for images, labels in loader:
        images, labels = images.to(device), labels.to(device)
        optimizer.zero_grad()
        outputs = model(images)
        loss = loss_fn(outputs, labels)
        loss.backward()
        optimizer.step()
        total_loss += loss.item() * labels.size(0)
        correct += (outputs.argmax(dim=1) == labels).sum().item()
        seen += labels.size(0)
    return total_loss / seen, correct / seen


@torch.no_grad()
def evaluate_epoch(model, loader, device, loss_fn, n_classes=len(prep.CLASSES)):
    """Validation pass: loss, accuracy, macro-F1 and balanced accuracy."""
    model.eval()
    total_loss, seen = 0.0, 0
    all_preds, all_labels = [], []
    for images, labels in loader:
        images, labels = images.to(device), labels.to(device)
        outputs = model(images)
        total_loss += loss_fn(outputs, labels).item() * labels.size(0)
        seen += labels.size(0)
        all_preds.append(outputs.argmax(dim=1).cpu().numpy())
        all_labels.append(labels.cpu().numpy())
    preds, labels = np.concatenate(all_preds), np.concatenate(all_labels)
    return {
        "loss": total_loss / seen,
        "acc": float((preds == labels).mean()),
        "macro_f1": float(f1_score(labels, preds, labels=list(range(n_classes)), average="macro", zero_division=0)),
        "balanced_acc": float(balanced_accuracy_score(labels, preds)),
    }


def save_checkpoint(path, model, cfg: TrainConfig, epoch: int, score: float) -> None:
    torch.save({
        "model_state": {k: v.detach().cpu() for k, v in model.state_dict().items()},
        "model_name": cfg.model_name, "classes": list(prep.CLASSES), "image_size": cfg.image_size,
        "mean": list(prep.IMAGENET_MEAN), "std": list(prep.IMAGENET_STD),
        "monitor": cfg.monitor, "best_epoch": int(epoch), "best_score": float(score),
        "config": cfg.to_dict(),
        "versions": {"torch": str(torch.__version__), "python": platform.python_version()},   # plain text, not a TorchVersion object
    }, path)


def run_experiment(cfg: TrainConfig, train_df, val_df, cache, runs_dir, device=None, overwrite=False, verbose=True):
    """Train one model with the controls described in the module docstring. Returns the run summary (a dict)."""
    device = device or get_device()
    seed_everything(cfg.seed)
    run_dir = Path(runs_dir) / cfg.run_name
    if run_dir.exists():
        if not overwrite:
            raise FileExistsError(f"{run_dir} already exists; choose a new run_name or pass overwrite=True")
        shutil.rmtree(run_dir)
    run_dir.mkdir(parents=True)
    save_json(cfg.to_dict(), run_dir / "config.json")
    best_path = run_dir / "best.pt"

    train_loader, val_loader = make_train_val_loaders(train_df, val_df, cache, cfg.batch_size, cfg.seed, cfg.image_size)
    n_classes = len(prep.CLASSES)
    model = build_model(cfg.model_name, n_classes, freeze_backbone=True).to(device)
    params_total, params_trainable = count_params(model)

    if cfg.use_class_weights:   # weights come from TRAINING labels only
        weights = torch.tensor(prep.class_weights(train_df["label_idx"].values, n_classes), dtype=torch.float32)
        train_loss_fn = nn.CrossEntropyLoss(weight=weights.to(device))
    else:
        train_loss_fn = nn.CrossEntropyLoss()
    val_loss_fn = nn.CrossEntropyLoss()  # always unweighted, so all runs are comparable

    mode, metric_key = monitor_mode(cfg.monitor), cfg.monitor.replace("val_", "")
    best = EarlyStopper(mode, patience=10 ** 9)   # global best across all stages; it never stops training
    history, stop_reasons, stage_epochs = [], {}, {}
    stages = [("head", cfg.max_epochs, cfg.lr)]
    if cfg.fine_tune_blocks > 0:
        stages.append(("finetune", cfg.fine_tune_max_epochs, cfg.fine_tune_lr))

    started, epoch = time.time(), 0
    for stage_name, stage_max_epochs, stage_lr in stages:
        if stage_name == "finetune":   # continue from the BEST weights found so far, not from the last epoch
            model.load_state_dict(read_checkpoint(best_path, device)["model_state"])
            unfreeze_last_blocks(model, cfg.fine_tune_blocks)
        optimizer = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad], lr=stage_lr,
                                      weight_decay=cfg.weight_decay)
        scheduler = torch.optim.lr_scheduler.ReduceLROnPlateau(
            optimizer, mode=mode, factor=cfg.scheduler_factor, patience=cfg.scheduler_patience, min_lr=cfg.min_lr)
        stopper = EarlyStopper(mode, cfg.early_stop_patience, cfg.early_stop_min_delta)
        stop_reasons[stage_name], ran = "max_epochs reached", 0

        for _ in range(stage_max_epochs):
            epoch += 1
            t_epoch = time.time()
            train_loss, train_acc = train_one_epoch(model, train_loader, optimizer, train_loss_fn, device)
            val = evaluate_epoch(model, val_loader, device, val_loss_fn, n_classes)
            score = val[metric_key]
            is_best = best.update(score, epoch)
            if is_best:
                save_checkpoint(best_path, model, cfg, epoch, score)   # saved immediately, never overwritten by worse epochs
            stopper.update(score, epoch)
            lr_now = optimizer.param_groups[0]["lr"]
            history.append({"epoch": epoch, "stage": stage_name, "lr": lr_now, "train_loss": train_loss,
                            "train_acc": train_acc, "val_loss": val["loss"], "val_acc": val["acc"],
                            "val_macro_f1": val["macro_f1"], "val_balanced_acc": val["balanced_acc"],
                            "seconds": time.time() - t_epoch, "is_best": is_best})
            scheduler.step(score)
            ran += 1
            if verbose:
                print(f"epoch {epoch:2d} [{stage_name}] lr {lr_now:.1e} | train loss {train_loss:.3f} | "
                      f"val loss {val['loss']:.3f} | val macro-F1 {val['macro_f1']:.3f} | "
                      f"val bal.acc {val['balanced_acc']:.3f} | {time.time() - t_epoch:.0f}s" + ("  <- new best" if is_best else ""))
            if stopper.should_stop:
                stop_reasons[stage_name] = f"early stopping after {cfg.early_stop_patience} epochs without improvement"
                break
        stage_epochs[stage_name] = ran

    total_seconds = time.time() - started
    history_df = pd.DataFrame(history)
    history_df.to_csv(run_dir / "history.csv", index=False)
    fig = plot_history(history_df, run_dir / "history.png", best_epoch=best.best_epoch)
    plt.close(fig)

    best_row = history_df[history_df["epoch"] == best.best_epoch].iloc[0]
    last_row = history_df.iloc[-1]
    summary = {
        "run_name": cfg.run_name, "model_name": cfg.model_name, "monitor": cfg.monitor,
        "best_epoch": int(best.best_epoch), "best_score": float(best.best),
        "best_metrics": {"loss": float(best_row["val_loss"]), "acc": float(best_row["val_acc"]),
                         "macro_f1": float(best_row["val_macro_f1"]), "balanced_acc": float(best_row["val_balanced_acc"])},
        "last_epoch": int(last_row["epoch"]),
        "last_metrics": {"loss": float(last_row["val_loss"]), "acc": float(last_row["val_acc"]),
                         "macro_f1": float(last_row["val_macro_f1"]), "balanced_acc": float(last_row["val_balanced_acc"])},
        "epochs_run": int(len(history_df)), "stage_epochs": stage_epochs, "stop_reasons": stop_reasons,
        "total_seconds": total_seconds, "seconds_per_epoch": total_seconds / len(history_df),
        "device": str(device), "torch_version": str(torch.__version__), "python_version": platform.python_version(),
        "platform": platform.platform(), "params_total": params_total, "params_trainable_stage1": params_trainable,
        "checkpoint_mb": round(best_path.stat().st_size / 1e6, 1),
    }
    save_json(summary, run_dir / "summary.json")
    if verbose:
        print(f"\nbest epoch {summary['best_epoch']} ({cfg.monitor} = {summary['best_score']:.4f}) | "
              f"last epoch {summary['last_epoch']} ({cfg.monitor} = {last_row[cfg.monitor]:.4f}) | "
              f"{total_seconds / 60:.1f} min on {device} | saved to {run_dir}")
    return summary


def verify_best_checkpoint(run_dir, val_df, cache, device=None, batch_size=32) -> dict:
    """Evidence that the saved checkpoint really is the best epoch: reload best.pt from disk, score it on the
    validation set again, and compare with the score recorded during training and with the LAST epoch."""
    import json
    device = device or get_device()
    run_dir = Path(run_dir)
    model, ckpt = load_checkpoint(run_dir / "best.pt", device)
    loader = make_eval_loader(val_df, cache, batch_size, ckpt["mean"], ckpt["std"], ckpt["image_size"])
    val = evaluate_epoch(model, loader, device, nn.CrossEntropyLoss(), len(ckpt["classes"]))
    recomputed = val[ckpt["monitor"].replace("val_", "")]
    summary = json.loads((run_dir / "summary.json").read_text(encoding="utf-8"))
    last = summary["last_metrics"][ckpt["monitor"].replace("val_", "")]
    return {"monitor": ckpt["monitor"], "saved_best_score": ckpt["best_score"], "recomputed_from_disk": recomputed,
            "scores_match": abs(recomputed - ckpt["best_score"]) < 1e-4, "best_epoch": ckpt["best_epoch"],
            "last_epoch": summary["last_epoch"], "last_epoch_score": last}


def overfit_tiny_batch(model_name, images, labels, steps=40, lr=3e-4, device=None, seed=42):
    """Pipeline sanity test: a model must be able to memorise ONE small batch. The loss should fall steadily
    towards zero. If it does not, something is wrong with labels, transforms, loss or code."""
    device = device or get_device()
    seed_everything(seed)
    model = build_model(model_name, len(prep.CLASSES), freeze_backbone=False).to(device)
    model.train()
    optimizer = torch.optim.AdamW(model.parameters(), lr=lr)
    loss_fn, images, labels, losses = nn.CrossEntropyLoss(), images.to(device), labels.to(device), []
    for _ in range(steps):
        optimizer.zero_grad()
        loss = loss_fn(model(images), labels)
        loss.backward()
        optimizer.step()
        losses.append(loss.item())
    return losses
