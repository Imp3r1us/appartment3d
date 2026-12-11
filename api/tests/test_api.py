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


def test_access_key_and_daily_limit(tmp_path, monkeypatch):
    import app.main as main

    monkeypatch.setattr(main, "DATA_DIR", tmp_path / "data")
    monkeypatch.setattr(main, "ACCESS_KEY", "secret")
    monkeypatch.setattr(main, "DAILY_LIMIT", 1)
    submitted = []
    monkeypatch.setattr(main.hooks, "submit", lambda job_id, video: submitted.append(job_id))
    client = TestClient(main.app)
    files = {"video": ("walk.mp4", b"x", "video/mp4")}
    assert client.post("/api/jobs", files=files).status_code == 401
    assert client.post("/api/jobs", files=files, headers={"X-Access-Key": "nope"}).status_code == 401
    ok = client.post("/api/jobs", files=files, headers={"X-Access-Key": "secret"})
    assert ok.status_code == 200 and len(submitted) == 1
    assert client.get(f"/api/jobs/{ok.json()['id']}").status_code == 401
    assert client.get(f"/api/jobs/{ok.json()['id']}", headers={"X-Access-Key": "secret"}).status_code == 200
    assert client.post("/api/jobs", files=files, headers={"X-Access-Key": "secret"}).status_code == 429
