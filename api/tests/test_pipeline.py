import numpy as np

from app.pipeline.align import align_to_floor
from app.pipeline.layout import extract_layout
from app.pipeline.plan import build_plan
from app.pipeline.synthetic import apartment, to_camera_frame


def _layout():
    cam = to_camera_frame(apartment())
    plan_pts = align_to_floor(cam)
    return plan_pts, *extract_layout(plan_pts)


def test_floor_alignment_recovers_heights():
    plan_pts = align_to_floor(to_camera_frame(apartment()))
    z = plan_pts[:, 2]
    assert abs(np.percentile(z, 2)) < 0.05  # floor at 0
    assert abs(np.percentile(z, 99) - 2.5) < 0.08  # ceiling at 2.5 m


def test_walls_found_with_right_lengths():
    _, walls, ceiling, _ = _layout()
    assert abs(ceiling - 2.5) < 0.1
    lengths = sorted(round(w.end - w.start, 1) for w in walls)
    # 2 long outer walls (7 m), 3 short ones (4.5 m: two outer + the partition)
    assert len(walls) == 5, lengths
    assert lengths[-2:] == [7.0, 7.0] or all(abs(a - 7.0) < 0.15 for a in lengths[-2:])
    assert all(abs(a - 4.5) < 0.15 for a in lengths[:3]), lengths


def test_doors_and_windows_found():
    _, walls, _, _ = _layout()
    ops = [o for w in walls for o in w.openings]
    doors = [o for o in ops if o["type"] == "door"]
    windows = [o for o in ops if o["type"] == "window"]
    assert len(doors) == 2, ops
    assert len(windows) == 2, ops
    assert all(abs(d["width"] - 0.85) < 0.2 for d in doors)
    assert sorted(round(w["width"], 1) for w in windows) == [1.2, 1.4] or all(1.0 <= w["width"] <= 1.6 for w in windows)


def test_plan_json_shape():
    pts, walls, ceiling, theta = _layout()
    plan = build_plan(walls, ceiling, pts, None, theta)
    assert plan["version"] == 1
    assert len(plan["walls"]) == 5
    ids = {w["id"] for w in plan["walls"]}
    assert all(o["wallId"] in ids for o in plan["openings"])
    assert len(plan["pointCloud"]["positions"]) % 3 == 0
    xs = [c[0] for w in plan["walls"] for c in (w["a"], w["b"])]
    assert min(xs) == 0
