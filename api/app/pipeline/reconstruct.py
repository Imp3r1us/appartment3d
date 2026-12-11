"""Frames -> metric point cloud, using MapAnything (Meta / CMU).

MapAnything takes unposed images and predicts cameras and depth in metres.
We use the Apache-2.0 checkpoint so the result can be used commercially;
set APPARTMENT3D_MODEL=facebook/map-anything for the (non-commercial) default.

Runs on NVIDIA (CUDA) or AMD (ROCm build of PyTorch, Linux) GPUs. CPU works
but is very slow.
"""

from __future__ import annotations

import os
from pathlib import Path

import numpy as np

MODEL_ID = os.environ.get("APPARTMENT3D_MODEL", "facebook/map-anything-apache")

_model = None


def _load():
    global _model
    if _model is None:
        os.environ.setdefault("PYTORCH_CUDA_ALLOC_CONF", "expandable_segments:True")
        import torch
        from mapanything.models import MapAnything

        device = "cuda" if torch.cuda.is_available() else "cpu"  # ROCm also reports as "cuda"
        _model = MapAnything.from_pretrained(MODEL_ID).to(device)
    return _model


def reconstruct(frames: list[Path], max_points: int = 400_000) -> tuple[np.ndarray, np.ndarray]:
    """Return (points Nx3 in metres, colors Nx3 in 0..1) in the first camera's frame (OpenCV axes)."""
    from mapanything.utils.image import load_images

    import torch

    model = _load()
    views = load_images([str(p) for p in frames])
    # Older GPUs (e.g. Colab's T4) have no native bfloat16: use float16 there.
    native_bf16 = torch.cuda.is_available() and torch.cuda.get_device_capability()[0] >= 8
    amp_dtype = "bf16" if native_bf16 else "fp16"
    preds = model.infer(
        views,
        memory_efficient_inference=True,
        use_amp=True,
        amp_dtype=amp_dtype,
        apply_mask=True,
        mask_edges=True,
        apply_confidence_mask=True,
        confidence_percentile=30,
    )
    pts, cols = [], []
    for p in preds:
        xyz = p["pts3d"].float().cpu().numpy().reshape(-1, 3)
        mask = p["mask"].cpu().numpy().reshape(-1).astype(bool)
        rgb = p["img_no_norm"].float().cpu().numpy().reshape(-1, 3)
        if rgb.max() > 1.5:  # 0..255 images
            rgb = rgb / 255.0
        pts.append(xyz[mask])
        cols.append(rgb[mask])
    points = np.concatenate(pts).astype(np.float32)
    colors = np.clip(np.concatenate(cols), 0, 1).astype(np.float32)
    if len(points) > max_points:
        keep = np.random.default_rng(0).choice(len(points), max_points, replace=False)
        points, colors = points[keep], colors[keep]
    return points, colors
