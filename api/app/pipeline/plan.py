"""Build the plan JSON that the browser app reads (see web/src/plan/types.ts)."""

from __future__ import annotations

import uuid

import numpy as np

from .layout import WallSeg, rotate_xy


def _id() -> str:
    return uuid.uuid4().hex[:8]


def build_plan(walls: list[WallSeg], ceiling: float, points: np.ndarray, colors: np.ndarray | None,
               theta: float, name: str = "My apartment", max_points: int = 60_000) -> dict:
    pts = rotate_xy(points, theta)
    # recentre so the plan starts near (0, 0)
    if walls:
        xs = [c for w in walls for e in w.endpoints() for c in (e[0],)]
        ys = [c for w in walls for e in w.endpoints() for c in (e[1],)]
        ox, oy = min(xs), min(ys)
    else:
        ox, oy = float(pts[:, 0].min()), float(pts[:, 1].min())
    pts[:, 0] -= ox
    pts[:, 1] -= oy

    plan_walls, openings = [], []
    for w in walls:
        (ax, ay), (bx, by) = w.endpoints()
        wid = _id()
        plan_walls.append({
            "id": wid,
            "a": [round(ax - ox, 3), round(ay - oy, 3)],
            "b": [round(bx - ox, 3), round(by - oy, 3)],
            "thickness": 0.12,
            "height": round(ceiling, 2),
        })
        for o in w.openings:
            openings.append({"id": _id(), "wallId": wid, **{k: round(v, 3) if isinstance(v, float) else v for k, v in o.items()}})

    keep = np.arange(len(pts))
    if len(pts) > max_points:
        keep = np.random.default_rng(0).choice(len(pts), max_points, replace=False)
    # drop the ceiling so the top-down view is readable
    keep = keep[pts[keep, 2] < ceiling - 0.1]
    cloud = {"positions": np.round(pts[keep], 3).reshape(-1).tolist()}
    if colors is not None:
        cloud["colors"] = np.round(colors[keep], 2).reshape(-1).tolist()

    return {"version": 1, "name": name, "walls": plan_walls, "openings": openings, "furniture": [], "pointCloud": cloud}
