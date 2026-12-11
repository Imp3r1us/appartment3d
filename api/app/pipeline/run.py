"""The full pipeline: video -> plan JSON."""

from __future__ import annotations

import os
from collections.abc import Callable
from pathlib import Path

from .align import align_to_floor
from .frames import extract_frames
from .layout import extract_layout
from .plan import build_plan

Progress = Callable[[str, float], None]


def run_pipeline(video: Path, work_dir: Path, progress: Progress) -> dict:
    progress("Picking sharp frames from the video", 0.05)
    frames = extract_frames(video, work_dir / "frames")

    if os.environ.get("APPARTMENT3D_FAKE_RECONSTRUCTION") == "1":
        # No GPU: use a synthetic two-room flat so the rest of the app can be tested.
        from .synthetic import apartment, to_camera_frame

        progress("Fake reconstruction (APPARTMENT3D_FAKE_RECONSTRUCTION=1)", 0.3)
        points, colors = to_camera_frame(apartment()), None
    else:
        progress(f"Reconstructing 3D from {len(frames)} frames (GPU)", 0.2)
        from .reconstruct import reconstruct

        points, colors = reconstruct(frames)

    progress("Finding the floor", 0.75)
    plan_pts = align_to_floor(points)
    progress("Finding walls, doors and windows", 0.85)
    walls, ceiling, theta = extract_layout(plan_pts)
    if not walls:
        raise ValueError("No walls found. Try filming more slowly and closer to the walls.")
    progress("Building the plan", 0.95)
    return build_plan(walls, ceiling, plan_pts, colors, theta)
