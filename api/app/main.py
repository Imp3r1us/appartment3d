"""HTTP API: upload a video, follow the job, download the plan.

By default jobs run one at a time in a background thread (the GPU can only
hold one reconstruction). Job state lives on disk under DATA_DIR, so it
survives restarts. A host such as Modal (see ../modal_app.py) can replace
`hooks` to run jobs on a separate GPU machine with shared storage.
"""

from __future__ import annotations

import json
import os
import shutil
import threading
import traceback
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from .pipeline.run import run_pipeline

DATA_DIR = Path(os.environ.get("APPARTMENT3D_DATA", "data")).resolve()

MAX_UPLOAD = 1024 * 1024 * 1024  # 1 GB

app = FastAPI(title="Appartment3d API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.environ.get("APPARTMENT3D_CORS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)
executor = ThreadPoolExecutor(max_workers=1)
lock = threading.Lock()


class Hooks:
    """Points where a hosting platform can plug in."""

    def submit(self, job_id: str, video: Path) -> None:
        executor.submit(process, job_id, video)

    def after_write(self) -> None:
        """Called after job files are written (e.g. to commit shared storage)."""

    def before_read(self) -> None:
        """Called before job files are read (e.g. to reload shared storage)."""


hooks = Hooks()


def job_dir(job_id: str) -> Path:
    try:
        uuid.UUID(job_id)
    except ValueError:
        raise HTTPException(404, "Unknown job") from None
    return DATA_DIR / job_id


def write_status(job_id: str, **fields) -> dict:
    path = job_dir(job_id) / "job.json"
    with lock:
        status = json.loads(path.read_text()) if path.exists() else {"id": job_id}
        status.update(fields)
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(status))
        tmp.replace(path)
    hooks.after_write()
    return status


def process(job_id: str, video: Path) -> None:
    d = job_dir(job_id)
    try:
        write_status(job_id, status="running")
        plan = run_pipeline(video, d, lambda step, p: write_status(job_id, step=step, progress=p))
        (d / "plan.json").write_text(json.dumps(plan))
        hooks.after_write()
        write_status(job_id, status="done", step="Done", progress=1.0)
    except Exception as e:  # report any failure to the browser
        traceback.print_exc()
        write_status(job_id, status="failed", step="Failed", error=str(e) or type(e).__name__)


@app.post("/api/jobs")
def create_job(video: UploadFile) -> dict:
    job_id = str(uuid.uuid4())
    d = DATA_DIR / job_id
    d.mkdir(parents=True)
    suffix = Path(video.filename or "video.mp4").suffix.lower()
    if suffix not in {".mp4", ".mov", ".m4v", ".webm", ".avi", ".mkv"}:
        suffix = ".mp4"
    dest = d / f"video{suffix}"
    size = 0
    with dest.open("wb") as f:
        while chunk := video.file.read(1024 * 1024):
            size += len(chunk)
            if size > MAX_UPLOAD:
                f.close()
                shutil.rmtree(d)
                raise HTTPException(413, "Video is larger than 1 GB")
            f.write(chunk)
    status = write_status(job_id, status="queued", step="Waiting for the GPU", progress=0.0)
    hooks.submit(job_id, dest)
    return status


@app.get("/api/jobs/{job_id}")
def get_job(job_id: str) -> dict:
    hooks.before_read()
    path = job_dir(job_id) / "job.json"
    if not path.exists():
        raise HTTPException(404, "Unknown job")
    return json.loads(path.read_text())


@app.get("/api/jobs/{job_id}/plan")
def get_plan(job_id: str):
    hooks.before_read()
    path = job_dir(job_id) / "plan.json"
    if not path.exists():
        raise HTTPException(404, "Plan not ready")
    return FileResponse(path, media_type="application/json")


@app.get("/api/health")
def health() -> dict:
    return {"ok": True, "fake_reconstruction": os.environ.get("APPARTMENT3D_FAKE_RECONSTRUCTION") == "1"}
