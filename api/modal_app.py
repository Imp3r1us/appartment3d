"""Host the API on Modal (https://modal.com) with a cloud GPU.

The web endpoint runs on a cheap CPU container and stores uploads on a shared
volume; each video is processed by a GPU function that scales to zero when idle.

Deploy:  cd api && modal deploy modal_app.py
(GitHub does this automatically: .github/workflows/deploy-api.yml)
"""

from __future__ import annotations

import os

import modal

GPU = os.environ.get("APPARTMENT3D_GPU", "T4")

image = (
    modal.Image.debian_slim(python_version="3.12")
    .apt_install("git", "libgl1", "libglib2.0-0")
    .pip_install(
        "fastapi>=0.115",
        "python-multipart>=0.0.9",
        "numpy>=1.26",
        "opencv-python-headless>=4.9",
    )
    .pip_install("git+https://github.com/facebookresearch/map-anything")
    .env({"APPARTMENT3D_DATA": "/data", "HF_HOME": "/models"})
    .add_local_python_source("app")
)

# The access key comes from the GitHub secret APPARTMENT3D_KEY at deploy time.
if "APPARTMENT3D_KEY" not in os.environ and modal.is_local():
    raise SystemExit("Set APPARTMENT3D_KEY (a password the app will need) before deploying")
access = modal.Secret.from_dict({
    "APPARTMENT3D_KEY": os.environ.get("APPARTMENT3D_KEY", ""),
    "APPARTMENT3D_DAILY_LIMIT": os.environ.get("APPARTMENT3D_DAILY_LIMIT", "10"),
})

data = modal.Volume.from_name("appartment3d-data", create_if_missing=True)
models = modal.Volume.from_name("appartment3d-models", create_if_missing=True)

app = modal.App("appartment3d", image=image)


# max_containers=1: never more than one GPU running at a time
@app.function(gpu=GPU, volumes={"/data": data, "/models": models}, timeout=60 * 30, max_containers=1)
def process_video(job_id: str, video_path: str) -> None:
    from pathlib import Path

    import app.main as main

    class GpuHooks(main.Hooks):
        def after_write(self) -> None:
            data.commit()

    main.hooks = GpuHooks()
    data.reload()
    main.process(job_id, Path(video_path))
    models.commit()  # keep downloaded model weights for next time


@app.function(volumes={"/data": data}, timeout=60 * 10, secrets=[access], max_containers=2)
@modal.concurrent(max_inputs=20)
@modal.asgi_app()
def web():
    import app.main as main

    class WebHooks(main.Hooks):
        def submit(self, job_id, video) -> None:
            data.commit()
            process_video.spawn(job_id, str(video))

        def after_write(self) -> None:
            data.commit()

        def before_read(self) -> None:
            data.reload()

    main.hooks = WebHooks()
    return main.app
