"""Find walls, doors and windows in an upright point cloud (geometric method).

Assumes a "Manhattan" apartment: walls meet at right angles, which is true of
most flats. Works on plan coordinates from align.py (z = height above floor).

Steps:
1. Estimate the ceiling height.
2. Find the wall orientation that makes the top-down point histogram sharpest
   and rotate so walls are axis-aligned.
3. Rasterise the points into a top-down grid, keeping cells whose points cover
   most of the wall height up to the ceiling (this drops furniture), find long
   straight runs along rows and columns, and merge neighbours into walls.
4. Snap wall ends to perpendicular walls so corners close.
5. Look for gaps along each wall: empty from the floor up = door, empty in the
   middle but filled below = window.
"""

from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np

RES = 0.05  # grid cell size, metres


@dataclass
class WallSeg:
    axis: int  # 0: runs along x (horizontal on the plan), 1: runs along y
    pos: float  # coordinate across the wall (y for axis 0, x for axis 1)
    start: float
    end: float
    weight: float = 0.0
    openings: list[dict] = field(default_factory=list)

    def endpoints(self):
        if self.axis == 0:
            return (self.start, self.pos), (self.end, self.pos)
        return (self.pos, self.start), (self.pos, self.end)


def ceiling_height(points: np.ndarray) -> float:
    z = points[:, 2]
    return float(np.clip(np.percentile(z, 99), 2.2, 3.6))


def dominant_angle(xy: np.ndarray) -> float:
    """Angle (radians, 0..pi/2) that best aligns walls with the axes."""
    best, best_score = 0.0, -1.0
    sample = xy if len(xy) < 60_000 else xy[np.random.default_rng(0).choice(len(xy), 60_000, replace=False)]

    def score(theta: float) -> float:
        c, s = np.cos(theta), np.sin(theta)
        r = sample @ np.array([[c, -s], [s, c]])
        total = 0.0
        for k in range(2):
            h, _ = np.histogram(r[:, k], bins=np.arange(r[:, k].min(), r[:, k].max() + RES, RES))
            total += float((h.astype(np.float64) ** 2).sum())
        return total

    for deg in np.arange(0, 90, 1.0):
        sc = score(np.radians(deg))
        if sc > best_score:
            best, best_score = np.radians(deg), sc
    # refine around the best
    for deg in np.arange(np.degrees(best) - 1, np.degrees(best) + 1, 0.1):
        sc = score(np.radians(deg))
        if sc > best_score:
            best, best_score = np.radians(deg), sc
    return float(best)


def rotate_xy(points: np.ndarray, theta: float) -> np.ndarray:
    c, s = np.cos(theta), np.sin(theta)
    out = points.copy()
    out[:, :2] = points[:, :2] @ np.array([[c, -s], [s, c]])
    return out


def _runs(mask: np.ndarray, max_gap: int, min_len: int, bridge: np.ndarray | None = None) -> list[tuple[int, int]]:
    """Runs of True in a 1D mask. [start, end) indices.

    Gaps up to max_gap cells are bridged; longer gaps are bridged too when most
    cells in them are True in `bridge` (e.g. wall above a door or window).
    """
    idx = np.flatnonzero(mask)
    if len(idx) == 0:
        return []
    runs, s, prev = [], idx[0], idx[0]
    for i in idx[1:]:
        gap = i - prev - 1
        if gap > max_gap and not (bridge is not None and bridge[prev + 1:i].mean() >= 0.6):
            runs.append((s, prev + 1))
            s = i
        prev = i
    runs.append((s, prev + 1))
    return [(a, b) for a, b in runs if b - a >= min_len]


def wall_grids(points: np.ndarray, ceiling: float):
    """Top-down grids of wall evidence.

    A cell is "wall" when points cover most of the height between 1 m and the
    ceiling (furniture tops and other horizontal surfaces only cover one height)
    and reach up near the ceiling (most furniture does not). A cell is "lintel"
    when there are points just under the ceiling: the wall above a door/window.
    """
    lo, hi = 1.0, ceiling - 0.1
    band = points[(points[:, 2] > lo) & (points[:, 2] < hi)]
    if len(band) < 100:
        return None
    x0, y0 = band[:, 0].min(), band[:, 1].min()
    ix = ((band[:, 0] - x0) / RES).astype(int)
    iy = ((band[:, 1] - y0) / RES).astype(int)
    n_z = max(1, int((hi - lo) / 0.1))
    iz = np.minimum(((band[:, 2] - lo) / 0.1).astype(int), n_z - 1)
    shape = (iy.max() + 1, ix.max() + 1)
    cells = np.unique(np.stack([iy, ix, iz], 1), axis=0)
    filled = np.zeros(shape, np.int32)
    np.add.at(filled, (cells[:, 0], cells[:, 1]), 1)
    top = np.zeros(shape, bool)
    t = band[:, 2] > ceiling - 0.25
    top[iy[t], ix[t]] = True
    wall = (filled >= 0.5 * n_z) & top
    # the strip under the ceiling is thin, so allow it to sit one cell off the wall line
    lintel = top.copy()
    lintel[1:] |= top[:-1]
    lintel[:-1] |= top[1:]
    lintel[:, 1:] |= top[:, :-1]
    lintel[:, :-1] |= top[:, 1:]
    return wall, lintel, x0, y0


def find_walls(points: np.ndarray, ceiling: float, min_len: float = 0.6, max_gap: float = 0.3) -> list[WallSeg]:
    grids = wall_grids(points, ceiling)
    if grids is None:
        return []
    occ, lintel, x0, y0 = grids

    walls: list[WallSeg] = []
    for axis in (0, 1):
        g = occ if axis == 0 else occ.T
        br = lintel if axis == 0 else lintel.T
        origin_along, origin_across = (x0, y0) if axis == 0 else (y0, x0)
        segs = []  # (row, start, end, weight)
        for r in range(g.shape[0]):
            for a, b in _runs(g[r], round(max_gap / RES), round(min_len / RES), br[r] | g[r]):
                filled = (g[r, a:b] | br[r, a:b]).mean()
                if filled > 0.6:
                    segs.append((r, a, b, float(g[r, a:b].sum())))
        # merge segments in nearby rows that overlap along the wall
        segs.sort(key=lambda s: -s[3])
        used = [False] * len(segs)
        for i, (r, a, b, w) in enumerate(segs):
            if used[i]:
                continue
            used[i] = True
            rows, weights, lo, hi = [r], [w], a, b
            for j in range(i + 1, len(segs)):
                if used[j]:
                    continue
                r2, a2, b2, w2 = segs[j]
                overlap = min(hi, b2) - max(lo, a2)
                if abs(r2 - r) * RES <= 0.25 and overlap > 0.5 * min(hi - lo, b2 - a2):
                    used[j] = True
                    rows.append(r2)
                    weights.append(w2)
                    lo, hi = min(lo, a2), max(hi, b2)
            pos = origin_across + (np.average(rows, weights=weights) + 0.5) * RES
            walls.append(WallSeg(axis, float(pos), float(origin_along + lo * RES), float(origin_along + hi * RES), float(sum(weights))))
    return _snap_corners(walls)


def _snap_corners(walls: list[WallSeg], tol: float = 0.45) -> list[WallSeg]:
    """Extend or trim wall ends onto perpendicular walls so corners close."""
    for w in walls:
        for other in walls:
            if other.axis == w.axis:
                continue
            # other's line is at coordinate other.pos along w's direction
            if not (other.start - tol <= w.pos <= other.end + tol):
                continue
            if abs(w.start - other.pos) < tol:
                w.start = other.pos
            if abs(w.end - other.pos) < tol:
                w.end = other.pos
    return [w for w in walls if w.end - w.start >= 0.3]


def find_openings(points: np.ndarray, walls: list[WallSeg], ceiling: float, near: float = 0.15) -> None:
    """Detect doors and windows as gaps along each wall (fills wall.openings)."""
    for w in walls:
        across = points[:, 1] if w.axis == 0 else points[:, 0]
        along = points[:, 0] if w.axis == 0 else points[:, 1]
        sel = (np.abs(across - w.pos) < near) & (along > w.start) & (along < w.end)
        p_along, p_z = along[sel], points[sel, 2]
        n_bins = int((w.end - w.start) / RES)
        if n_bins < 8:
            continue
        b = np.clip(((p_along - w.start) / RES).astype(int), 0, n_bins - 1)

        def band(lo, hi):
            m = (p_z > lo) & (p_z < hi)
            return np.bincount(b[m], minlength=n_bins) > 0

        low = band(0.15, 0.75)
        mid = band(1.05, 1.75)
        empty_mid = ~mid
        # ignore the first/last 20 cm (corners are often poorly reconstructed)
        edge = round(0.2 / RES)
        empty_mid[:edge] = False
        empty_mid[-edge:] = False
        for a, e in _runs(empty_mid, 1, round(0.4 / RES)):
            width = (e - a) * RES
            centre = (a + e) / 2 * RES
            low_filled = low[a:e].mean()
            if low_filled < 0.3 and 0.6 <= width <= 1.6:
                w.openings.append({"type": "door", "offset": float(centre), "width": round(float(width), 2), "height": 2.04, "sill": 0.0})
            elif low_filled >= 0.6 and 0.4 <= width <= 3.0:
                w.openings.append({"type": "window", "offset": float(centre), "width": round(float(width), 2), "height": round(min(1.25, ceiling - 1.15), 2), "sill": 0.9})


def extract_layout(points: np.ndarray) -> tuple[list[WallSeg], float, float]:
    """Return (walls, ceiling height, rotation applied in radians)."""
    ceiling = ceiling_height(points)
    band = points[(points[:, 2] > 1.0) & (points[:, 2] < ceiling - 0.12)]
    theta = dominant_angle(band[:, :2]) if len(band) else 0.0
    rotated = rotate_xy(points, theta)
    walls = find_walls(rotated, ceiling)
    find_openings(rotated, walls, ceiling)
    return walls, ceiling, theta
