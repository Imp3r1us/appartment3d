# Appartment3d

Film your apartment, get an editable floor plan and 3D model, then furnish it in the browser.

![Plan editor and 3D view](docs/screenshot.png)

## How it works

```
phone video ──► API (FastAPI) ──► GPU worker
                                   1. pick ~2 sharp frames per second (OpenCV)
                                   2. frames → 3D points in metres (MapAnything)
                                   3. find the floor, make it level
                                   4. find walls, doors and windows (geometry)
                                   5. plan.json
browser app ◄─────────────────────┘
  • 2D plan editor: move walls, add doors/windows, fix the scale from one known length
  • 3D view
  • furniture catalogue: drag, rotate (R), resize, collision warnings in red
  • save/open plan files, export PNG
```

| Folder | What |
|---|---|
| `web/` | Browser app: Vite, React, TypeScript, react-three-fiber, Zustand |
| `api/` | API and processing pipeline: Python, FastAPI, NumPy, OpenCV, MapAnything |

The plan format is defined in `web/src/plan/types.ts` and produced by `api/app/pipeline/plan.py`.

## Use it from a phone

GitHub builds and hosts everything, nothing to install:

- **App:** every push to `main` publishes `web/` to GitHub Pages (`.github/workflows/deploy-web.yml`).
- **Video processing:** every push to `main` that touches `api/` deploys it to [Modal](https://modal.com) with a cloud GPU (`.github/workflows/deploy-api.yml`, `api/modal_app.py`). Modal's free plan includes monthly credits; an L4 GPU costs about $0.74 per hour of processing.

One-time setup (all doable from a phone browser):

1. Create a Modal account (sign in with GitHub) and an API token: modal.com → Settings → API Tokens.
2. In this repo: Settings → Secrets and variables → Actions:
   - Secrets `MODAL_TOKEN_ID` and `MODAL_TOKEN_SECRET` from step 1.
   - Secret `APPARTMENT3D_KEY`: a password you make up. Type it in the app under *Processing server*; without it nobody else can use your GPU. Each deploy also caps processing at 10 videos per 24 hours (`APPARTMENT3D_DAILY_LIMIT`) and one GPU at a time.
   - Variable `MODAL_ENABLED` = `true`.
3. Actions → *Deploy the video processing* → Run workflow. The log shows the URL, like `https://<you>--appartment3d-web.modal.run`.
4. Add a repository variable `API_URL` with that URL and re-run *Publish the web app* (or paste the URL in the app under *Processing server*).

## Run it locally

Browser app:

```bash
cd web
npm install
npm run dev          # http://localhost:5173
```

The app works on its own (demo flat, drawing walls by hand, furnishing). To turn videos into plans, also run the API:

```bash
cd api
python -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
# Without a GPU: a fake reconstruction (always the same two-room flat) to test the flow
APPARTMENT3D_FAKE_RECONSTRUCTION=1 uvicorn app.main:app --port 8000
```

Vite forwards `/api` to `localhost:8000`. To use a remote GPU server, build the web app with `VITE_API_URL=https://your-server/api`.

### Real reconstruction (GPU)

Easiest: open `notebooks/colab.ipynb` in [Google Colab](https://colab.research.google.com) with a free GPU. It can process one video and give you `plan.json`, or run the server and print a URL that you paste in the app under *Processing server*.

On your own machine:


1. Install PyTorch for your GPU: CUDA for NVIDIA, or the ROCm build for AMD (Linux).
2. Install MapAnything: `pip install git+https://github.com/facebookresearch/map-anything`.
3. Start the API without `APPARTMENT3D_FAKE_RECONSTRUCTION`.

By default the Apache-2.0 checkpoint `facebook/map-anything-apache` is used (allowed for commercial use). Set `APPARTMENT3D_MODEL` to try another.

## Tests

```bash
cd api && pytest        # pipeline tested on a synthetic scanned flat, plus the API
cd web && npm run build # type check + build
```

## Filming tips

Walk slowly, keep the phone at chest height and pan along each wall. Film doorways as you go through them, and finish where you started. Bare white walls, mirrors and big windows are the hardest parts: you can fix them in the plan editor.

## Roadmap

- [ ] Test on real apartment videos and tune the wall finder
- [ ] Host the GPU step so everything runs from the browser
- [ ] SpatialLM as an optional AI layout finder (also detects existing furniture)
- [ ] Rooms (named areas with surface in m²)
- [ ] Real 3D furniture models (GLB) instead of boxes
