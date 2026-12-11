import time

import cv2
import numpy as np
from fastapi.testclient import TestClient


def _make_video(path, seconds=3, fps=10):
    out = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"mp4v"), fps, (320, 240))
    rng = np.random.default_rng(0)
    for _ in range(seconds * fps):
        out.write(rng.integers(0, 255, (240, 320, 3), dtype=np.uint8))
    out.release()


def test_upload_and_process(tmp_path, monkeypatch):
    monkeypatch.setenv("APPARTMENT3D_FAKE_RECONSTRUCTION", "1")
    import app.main as main

    monkeypatch.setattr(main, "DATA_DIR", tmp_path / "data")
    client = TestClient(main.app)
    video = tmp_path / "walk.mp4"
    _make_video(video)
    with video.open("rb") as f:
        job = client.post("/api/jobs", files={"video": ("walk.mp4", f, "video/mp4")}).json()
    for _ in range(100):
        job = client.get(f"/api/jobs/{job['id']}").json()
        if job["status"] in ("done", "failed"):
            break
        time.sleep(0.1)
    assert job["status"] == "done", job
    plan = client.get(f"/api/jobs/{job['id']}/plan").json()
    assert len(plan["walls"]) == 5
    assert client.get("/api/jobs/not-a-uuid").status_code == 404
