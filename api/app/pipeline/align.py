"""Put the reconstruction upright: floor at height 0, gravity along -z.

Input points are in the first camera's OpenCV frame (x right, y down, z forward).
Output points are in plan coordinates: (x, y) on the floor, z = height above it,
with y flipped so the plan is not mirrored when drawn with y pointing down.
"""

from __future__ import annotations

import numpy as np


def fit_plane_ransac(points: np.ndarray, iters: int = 400, tol: float = 0.03, seed: int = 0,
                     normal_hint: np.ndarray | None = None, max_angle_deg: float = 35.0):
    """Return (normal, d, inlier_mask) of the plane n.x + d = 0 with most inliers.

    If normal_hint is given, only planes within max_angle_deg of it are considered.
    """
    rng = np.random.default_rng(seed)
    n_pts = len(points)
    best = (None, None, np.zeros(n_pts, bool))
    cos_max = np.cos(np.radians(max_angle_deg))
    sample = points if n_pts <= 50_000 else points[rng.choice(n_pts, 50_000, replace=False)]
    best_count = 0
    for _ in range(iters):
        a, b, c = sample[rng.choice(len(sample), 3, replace=False)]
        n = np.cross(b - a, c - a)
        norm = np.linalg.norm(n)
        if norm < 1e-9:
            continue
        n /= norm
        if normal_hint is not None:
            if np.dot(n, normal_hint) < 0:
                n = -n
            if np.dot(n, normal_hint) < cos_max:
                continue
        d = -np.dot(n, a)
        count = int((np.abs(sample @ n + d) < tol).sum())
        if count > best_count:
            best_count = count
            best = (n, d, None)
    n, d, _ = best
    if n is None:
        raise ValueError("Could not find the floor in the reconstruction")
    # refine on all inliers with least squares
    inl = np.abs(points @ n + d) < tol
    centroid = points[inl].mean(axis=0)
    _, _, vt = np.linalg.svd(points[inl] - centroid, full_matrices=False)
    n2 = vt[2] if np.dot(vt[2], n) > 0 else -vt[2]
    d2 = -np.dot(n2, centroid)
    return n2, d2, np.abs(points @ n2 + d2) < tol


def rotation_to(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    """Rotation matrix taking unit vector a onto unit vector b."""
    v = np.cross(a, b)
    c = float(np.dot(a, b))
    if c < -0.999999:
        # opposite vectors: rotate 180 degrees around any perpendicular axis
        axis = np.cross(a, [1, 0, 0]) if abs(a[0]) < 0.9 else np.cross(a, [0, 1, 0])
        axis /= np.linalg.norm(axis)
        return 2 * np.outer(axis, axis) - np.eye(3)
    vx = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + vx + vx @ vx / (1 + c)


def align_to_floor(points: np.ndarray) -> np.ndarray:
    """Return points in plan coordinates (see module docstring)."""
    up_hint = np.array([0.0, -1.0, 0.0])  # OpenCV camera: y points down
    # Candidate horizontal planes: floor and ceiling. The floor is the one with
    # most of the scene above it.
    n, d, inliers = fit_plane_ransac(points, normal_hint=up_hint)
    above = (points @ n + d) > 0.05
    if above.mean() < 0.5:
        # we found the ceiling (normal points up, scene is below): look again below it
        rest = points[~inliers]
        heights = rest @ n + d
        low = rest[heights < np.percentile(heights, 30)]
        n, d, _ = fit_plane_ransac(low, normal_hint=up_hint, seed=1)
    R = rotation_to(n, np.array([0.0, 0.0, 1.0]))
    out = (points + 0.0) @ R.T
    # floor plane after rotation is z = -d
    out[:, 2] += d
    out[:, 1] *= -1  # avoid a mirrored plan (y is drawn downwards)
    return out.astype(np.float32)
