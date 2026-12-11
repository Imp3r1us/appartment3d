"""A fake scanned apartment, to test the geometry without a GPU."""

from __future__ import annotations

import numpy as np

H = 2.5


def _wall_points(rng, a, b, holes, density=900):
    """Points on a vertical wall from a to b (plan coords), minus holes.

    holes: list of (offset_start, offset_end, z_bottom, z_top)
    """
    a, b = np.array(a, float), np.array(b, float)
    L = np.linalg.norm(b - a)
    n = int(L * H * density)
    t = rng.uniform(0, L, n)
    z = rng.uniform(0, H, n)
    keep = np.ones(n, bool)
    for s, e, zb, zt in holes:
        keep &= ~((t > s) & (t < e) & (z > zb) & (z < zt))
    t, z = t[keep], z[keep]
    d = (b - a) / L
    xy = a + t[:, None] * d
    return np.column_stack([xy, z])


def _box_points(rng, x0, y0, x1, y1, h, density=900):
    pts = []
    for a, b in [((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)), ((x0, y1), (x0, y0))]:
        p = _wall_points(rng, a, b, [], density)
        pts.append(p[p[:, 2] < h])
    n = int((x1 - x0) * (y1 - y0) * density)
    pts.append(np.column_stack([rng.uniform(x0, x1, n), rng.uniform(y0, y1, n), np.full(n, h)]))
    return np.concatenate(pts)


def apartment(seed: int = 0, noise: float = 0.01):
    """Two rooms (4.2 m and 2.8 m wide, 4.5 m deep), a partition with a door,
    an entrance door and two windows. Returns plan-coordinate points."""
    rng = np.random.default_rng(seed)
    pts = [
        _wall_points(rng, (0, 0), (7, 0), [(1.4, 2.8, 0.9, 2.2), (5.0, 6.2, 0.9, 2.2)]),  # windows
        _wall_points(rng, (7, 0), (7, 4.5), []),
        _wall_points(rng, (7, 4.5), (0, 4.5), [(1.05, 1.95, 0, 2.04)]),  # entrance door at x=5.5
        _wall_points(rng, (0, 4.5), (0, 0), []),
        # partition seen from both sides (6 cm either side of x = 4.2), door at y 3.2..4.0
        _wall_points(rng, (4.14, 0), (4.14, 4.5), [(3.2, 4.0, 0, 2.04)]),
        _wall_points(rng, (4.26, 0), (4.26, 4.5), [(3.2, 4.0, 0, 2.04)]),
    ]
    n = 7 * 4.5 * 300
    pts.append(np.column_stack([rng.uniform(0, 7, int(n)), rng.uniform(0, 4.5, int(n)), np.zeros(int(n))]))  # floor
    pts.append(np.column_stack([rng.uniform(0, 7, int(n)), rng.uniform(0, 4.5, int(n)), np.full(int(n), H)]))  # ceiling
    pts.append(_box_points(rng, 0.5, 3.5, 2.6, 4.4, 0.85))  # sofa
    pts.append(_box_points(rng, 6.3, 1.0, 6.9, 2.5, 2.2))  # wardrobe against a wall
    p = np.concatenate(pts)
    return p + rng.normal(0, noise, p.shape)


def to_camera_frame(plan_pts: np.ndarray, yaw_deg=27.0, tilt_deg=8.0, shift=(1.3, 1.5, 2.0)) -> np.ndarray:
    """Undo align.py: express plan points in a tilted OpenCV camera frame."""
    world = plan_pts * np.array([1, -1, 1])  # undo the y flip
    M = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)  # world z-up -> camera y-down
    yaw, tilt = np.radians(yaw_deg), np.radians(tilt_deg)
    Ry = np.array([[np.cos(yaw), 0, np.sin(yaw)], [0, 1, 0], [-np.sin(yaw), 0, np.cos(yaw)]])
    Rx = np.array([[1, 0, 0], [0, np.cos(tilt), -np.sin(tilt)], [0, np.sin(tilt), np.cos(tilt)]])
    return (world @ M.T) @ (Rx @ Ry).T + np.array(shift)
