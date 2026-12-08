"""Command-line training script.  Example (from the DermAI project folder):

    python ml/train.py --run-name m1_weighted --model mobilenet_v3_large --epochs 10 --class-weights

It trains with the TRAIN and VALIDATION splits only, and writes runs/<run-name>/ containing best.pt,
config.json, history.csv, history.png and summary.json. The test split is never loaded here.
"""
import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path(__file__).resolve().parent))

import pandas as pd  # noqa: E402

from dermai_ml import preprocessing as prep  # noqa: E402
from dermai_ml.controls import TrainConfig  # noqa: E402
from dermai_ml.training import get_device, run_experiment  # noqa: E402


def main():
    parser = argparse.ArgumentParser(description="Train one DermAI classifier (pretrained CNN, frozen backbone first).")
    parser.add_argument("--run-name", required=True)
    parser.add_argument("--model", default="mobilenet_v3_large", choices=["mobilenet_v3_large", "efficientnet_b0"])
    parser.add_argument("--epochs", type=int, default=10)
    parser.add_argument("--lr", type=float, default=1e-3)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--class-weights", action=argparse.BooleanOptionalAction, default=False)
    parser.add_argument("--monitor", default="val_macro_f1")
    parser.add_argument("--patience", type=int, default=4)
    parser.add_argument("--fine-tune-blocks", type=int, default=0)
    parser.add_argument("--overwrite", action="store_true")
    args = parser.parse_args()

    cfg = TrainConfig(run_name=args.run_name, model_name=args.model, max_epochs=args.epochs, lr=args.lr,
                      batch_size=args.batch_size, seed=args.seed, use_class_weights=args.class_weights,
                      monitor=args.monitor, early_stop_patience=args.patience, fine_tune_blocks=args.fine_tune_blocks)
    df = prep.load_manifest(ROOT / "data" / "splits" / "pad_split_v1.csv", ROOT / "data" / "raw" / "pad_ufes_20")
    train_df, val_df = df[df["split"] == "train"], df[df["split"] == "val"]   # the test split is not used here
    print(f"train {len(train_df)} | val {len(val_df)} | device {get_device()}")
    cache = prep.build_cache(pd.concat([train_df, val_df])["path"])
    run_experiment(cfg, train_df, val_df, cache, ROOT / "runs", overwrite=args.overwrite)


if __name__ == "__main__":
    main()
