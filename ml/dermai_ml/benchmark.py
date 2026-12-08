"""Inference-time measurement under identical conditions (same machine, same threads, batch size 1)."""
import statistics
import time

import torch

from . import preprocessing as prep
from .data import make_eval_transform


def _sync(device):
    if str(device).startswith("cuda"):
        torch.cuda.synchronize()


def _summarise(times_ms, device):
    ordered = sorted(times_ms)
    return {"median_ms": round(statistics.median(ordered), 2),
            "p95_ms": round(ordered[min(len(ordered) - 1, int(0.95 * len(ordered)))], 2),
            "mean_ms": round(statistics.mean(ordered), 2), "std_ms": round(statistics.pstdev(ordered), 2),
            "runs": len(ordered), "device": str(device), "threads": torch.get_num_threads()}


def benchmark_model(model, device="cpu", image_size=prep.IMAGE_SIZE, n_warmup=10, n_runs=100, threads=None):
    """Time ONE forward pass of the network alone (one image). Warm-up runs are discarded because the first
    calls are slower. The pixel values do not change the speed, so a random tensor is used."""
    if threads:
        torch.set_num_threads(threads)
    model = model.to(device).eval()
    x = torch.randn(1, 3, image_size, image_size, device=device)
    times = []
    with torch.no_grad():
        for _ in range(n_warmup):
            model(x)
        for _ in range(n_runs):
            _sync(device)
            start = time.perf_counter()
            model(x)
            _sync(device)
            times.append((time.perf_counter() - start) * 1000)
    return _summarise(times, device)


def benchmark_end_to_end(model, image_paths, device="cpu", mean=prep.IMAGENET_MEAN, std=prep.IMAGENET_STD,
                         image_size=prep.IMAGE_SIZE, n_warmup=3, threads=None):
    """Time the whole path for one image: read the file, preprocess, run the network, softmax."""
    if threads:
        torch.set_num_threads(threads)
    model = model.to(device).eval()
    transform = make_eval_transform(mean, std)
    times = []
    with torch.no_grad():
        for k, path in enumerate(image_paths):
            _sync(device)
            start = time.perf_counter()
            x = transform(prep.load_and_prepare(path, image_size)).unsqueeze(0).to(device)
            torch.softmax(model(x), dim=1)
            _sync(device)
            if k >= n_warmup:
                times.append((time.perf_counter() - start) * 1000)
    return _summarise(times, device)
