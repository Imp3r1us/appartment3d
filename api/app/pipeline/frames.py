"""Pick sharp, evenly spaced frames from a walkthrough video."""

from __future__ import annotations

from pathlib import Path

import cv2


def sharpness(gray) -> float:
    """Variance of the Laplacian: low values mean motion blur."""
    return float(cv2.Laplacian(gray, cv2.CV_64F).var())


def extract_frames(
    video: Path,
    out_dir: Path,
    per_second: float = 2.0,
    max_frames: int = 300,
    max_side: int = 1024,
) -> list[Path]:
    """Keep the sharpest frame in each 1/per_second window.

    Frames are resized so their longest side is at most `max_side` pixels.
    If the video is long, the sampling rate is lowered to stay under `max_frames`.
    """
    out_dir.mkdir(parents=True, exist_ok=True)
    cap = cv2.VideoCapture(str(video))
    if not cap.isOpened():
        raise ValueError(f"Cannot read video {video.name}")
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    duration = total / fps if total else 0
    if duration and duration * per_second > max_frames:
        per_second = max_frames / duration
    window = max(1, round(fps / per_second))

    paths: list[Path] = []
    best, best_score, idx = None, -1.0, 0
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        small = cv2.resize(frame, None, fx=0.25, fy=0.25)
        score = sharpness(cv2.cvtColor(small, cv2.COLOR_BGR2GRAY))
        if score > best_score:
            best, best_score = frame, score
        idx += 1
        if idx % window == 0 and best is not None:
            paths.append(_save(best, out_dir, len(paths), max_side))
            best, best_score = None, -1.0
    if best is not None:
        paths.append(_save(best, out_dir, len(paths), max_side))
    cap.release()
    if len(paths) < 2:
        raise ValueError("The video is too short: at least a few seconds of footage are needed")
    return paths


def _save(frame, out_dir: Path, i: int, max_side: int) -> Path:
    h, w = frame.shape[:2]
    k = min(1.0, max_side / max(h, w))
    if k < 1:
        frame = cv2.resize(frame, (round(w * k), round(h * k)), interpolation=cv2.INTER_AREA)
    path = out_dir / f"frame_{i:04d}.jpg"
    cv2.imwrite(str(path), frame, [cv2.IMWRITE_JPEG_QUALITY, 92])
    return path
