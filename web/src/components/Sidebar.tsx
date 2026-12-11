import { useRef, useState } from 'react'
import { getJob, getKey, getPlan, getServer, hasServer, setKey, setServer, uploadVideo, type Job } from '../api'
import { catalog } from '../plan/catalog'
import { planBounds, wallLength } from '../plan/geometry'
import { emptyPlan, type Plan } from '../plan/types'
import { samplePlan } from '../plan/sample'
import { useStore, type Tool } from '../store'

const tools: { id: Tool; label: string }[] = [
  { id: 'select', label: 'Select' },
  { id: 'wall', label: 'Draw walls' },
  { id: 'door', label: 'Add door' },
  { id: 'window', label: 'Add window' },
]

function download(name: string, blob: Blob) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

function Num({ label, value, onChange, step = 0.01 }: { label: string; value: number; onChange: (v: number) => void; step?: number }) {
  return (
    <label className="num">
      <span>{label}</span>
      <input
        type="number"
        step={step}
        value={Number(value.toFixed(3))}
        onChange={(e) => {
          const v = parseFloat(e.target.value)
          if (!Number.isNaN(v)) onChange(v)
        }}
      />
    </label>
  )
}

function VideoUpload() {
  const loadPlan = useStore((s) => s.loadPlan)
  const [job, setJob] = useState<Job | null>(null)
  const [upload, setUpload] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [server, setServerState] = useState(getServer())
  const [key, setKeyState] = useState(getKey())

  const onFile = async (file: File) => {
    setError(null)
    if (!hasServer()) {
      setError('Video processing is not set up yet: add the processing server URL below. Meanwhile you can draw the walls yourself with "Draw walls".')
      return
    }
    setJob(null)
    try {
      setUpload(0)
      let j = await uploadVideo(file, setUpload)
      setUpload(null)
      setJob(j)
      while (j.status === 'queued' || j.status === 'running') {
        await new Promise((r) => setTimeout(r, 2000))
        j = await getJob(j.id)
        setJob(j)
      }
      if (j.status === 'done') loadPlan(await getPlan(j.id))
      else setError(j.error ?? 'Processing failed')
    } catch (e) {
      setUpload(null)
      setError((e as Error).message)
    }
  }

  return (
    <section>
      <h3>1. Video of the apartment</h3>
      <p className="hint">Walk slowly through every room, keep the phone steady and pan along the walls. Film each doorway as you pass it.</p>
      <input type="file" accept="video/*" className="video-input" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      {upload !== null && <progress value={upload} max={1} />}
      {job && (
        <div className="job">
          {job.status === 'done' ? 'Plan loaded. Check the walls, then furnish.' : `${job.step} (${Math.round(job.progress * 100)}%)`}
          {job.status !== 'done' && <progress value={job.progress} max={1} />}
        </div>
      )}
      {error && <div className="error">{error}</div>}
      <details open={(!server || !key) && !import.meta.env.DEV}>
        <summary className="hint">Processing server</summary>
        <input
          className="server"
          placeholder="Same site (default)"
          value={server}
          onChange={(e) => {
            setServerState(e.target.value)
            setServer(e.target.value.trim())
          }}
        />
        <input
          className="server"
          type="password"
          placeholder="Access key"
          value={key}
          onChange={(e) => {
            setKeyState(e.target.value)
            setKey(e.target.value.trim())
          }}
        />
        <p className="hint">The server URL and your access key are only saved in this browser.</p>
      </details>
    </section>
  )
}

function Properties() {
  const s = useStore()
  const sel = s.selection
  if (!sel) return <p className="hint">Select a wall, door, window or piece of furniture to edit it.</p>
  if (sel.kind === 'wall') {
    const w = s.plan.walls.find((w) => w.id === sel.id)
    if (!w) return null
    return (
      <div className="props">
        <strong>Wall</strong> ({wallLength(w).toFixed(2)} m)
        <Num label="Thickness" value={w.thickness} onChange={(v) => s.patchWall(w.id, { thickness: v })} />
        <Num label="Height" value={w.height} onChange={(v) => s.patchWall(w.id, { height: v })} />
        <button onClick={s.removeSelected}>Delete</button>
      </div>
    )
  }
  if (sel.kind === 'opening') {
    const o = s.plan.openings.find((o) => o.id === sel.id)
    if (!o) return null
    return (
      <div className="props">
        <strong>{o.type === 'door' ? 'Door' : 'Window'}</strong>
        <Num label="Width" value={o.width} onChange={(v) => s.patchOpening(o.id, { width: v })} />
        <Num label="Height" value={o.height} onChange={(v) => s.patchOpening(o.id, { height: v })} />
        {o.type === 'window' && <Num label="Sill" value={o.sill} onChange={(v) => s.patchOpening(o.id, { sill: v })} />}
        <button onClick={s.removeSelected}>Delete</button>
      </div>
    )
  }
  const f = s.plan.furniture.find((f) => f.id === sel.id)
  if (!f) return null
  return (
    <div className="props">
      <strong>{f.name}</strong>
      <Num label="Width" value={f.w} onChange={(v) => s.patchFurniture(f.id, { w: v })} />
      <Num label="Depth" value={f.d} onChange={(v) => s.patchFurniture(f.id, { d: v })} />
      <Num label="Height" value={f.h} onChange={(v) => s.patchFurniture(f.id, { h: v })} />
      <Num label="Rotation" step={15} value={f.rotation} onChange={(v) => s.patchFurniture(f.id, { rotation: v })} />
      <button onClick={() => s.patchFurniture(f.id, { rotation: (f.rotation + 90) % 360 })}>Rotate 90°</button>
      <label className="num">
        <span>Colour</span>
        <input type="color" value={f.color} onChange={(e) => s.patchFurniture(f.id, { color: e.target.value })} />
      </label>
      <button onClick={s.removeSelected}>Delete</button>
    </div>
  )
}

function ScaleFix() {
  const s = useStore()
  const sel = s.selection
  const w = sel?.kind === 'wall' ? s.plan.walls.find((w) => w.id === sel.id) : undefined
  const [real, setReal] = useState('')
  if (!w) return <p className="hint">To fix the scale, select a wall whose real length you know.</p>
  const current = wallLength(w)
  return (
    <div className="props">
      <span>
        This wall measures {current.toFixed(2)} m. Real length:
      </span>
      <input type="number" step={0.01} value={real} placeholder="e.g. 3.20" onChange={(e) => setReal(e.target.value)} />
      <button
        disabled={!(parseFloat(real) > 0)}
        onClick={() => {
          s.rescale(parseFloat(real) / current)
          setReal('')
        }}
      >
        Rescale the whole plan
      </button>
    </div>
  )
}

export function Sidebar({ onClose }: { onClose?: () => void }) {
  const s = useStore()
  const fileRef = useRef<HTMLInputElement>(null)
  const categories = [...new Set(catalog.map((c) => c.category))]

  const addAtCentre = (id: string) => {
    const b = planBounds(s.plan.walls, [], 0)
    s.addFurniture(id, [Math.round(((b.minX + b.maxX) / 2) * 20) / 20, Math.round(((b.minY + b.maxY) / 2) * 20) / 20])
  }

  const exportPng = () => {
    const svg = document.querySelector('.plan2d svg') as SVGSVGElement | null
    if (!svg) return
    const clone = svg.cloneNode(true) as SVGSVGElement
    const styles = [...document.styleSheets].flatMap((ss) => [...ss.cssRules].map((r) => r.cssText)).join('\n')
    const style = document.createElementNS('http://www.w3.org/2000/svg', 'style')
    style.textContent = styles
    clone.prepend(style)
    const w = svg.clientWidth * 2
    const h = svg.clientHeight * 2
    clone.setAttribute('width', String(w))
    clone.setAttribute('height', String(h))
    const img = new Image()
    img.onload = () => {
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      const ctx = c.getContext('2d')!
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, w, h)
      ctx.drawImage(img, 0, 0)
      c.toBlob((b) => b && download(`${s.plan.name}.png`, b))
    }
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone))
  }

  return (
    <aside className="sidebar">
      <div className="sidebar-head">
        <h2>Appartment3d</h2>
        {onClose && (
          <button className="close" onClick={onClose}>
            Show plan
          </button>
        )}
      </div>
      <VideoUpload />

      <section>
        <h3>2. Fix the plan</h3>
        <div className="tools">
          {tools.map((t) => (
            <button key={t.id} className={s.tool === t.id ? 'active' : ''} onClick={() => s.setTool(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="tools">
          <button onClick={s.undo} disabled={!s.past.length}>Undo</button>
          <button onClick={s.redo} disabled={!s.future.length}>Redo</button>
          <button onClick={s.togglePoints} disabled={!s.plan.pointCloud}>
            {s.showPoints ? 'Hide' : 'Show'} scan
          </button>
        </div>
        <ScaleFix />
      </section>

      <section>
        <h3>3. Furnish</h3>
        <p className="hint">Drag an item onto the plan, or click it to add it in the middle.</p>
        {categories.map((cat) => (
          <details key={cat} open={cat === 'Living'}>
            <summary>{cat}</summary>
            <div className="catalog">
              {catalog
                .filter((c) => c.category === cat)
                .map((c) => (
                  <div
                    key={c.id}
                    className="catalog-item"
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData('text/catalog-id', c.id)}
                    onClick={() => {
                      addAtCentre(c.id)
                      onClose?.()
                    }}
                    title={`${c.w * 100} x ${c.d * 100} cm`}
                  >
                    <span className="swatch" style={{ background: c.color }} />
                    {c.name}
                  </div>
                ))}
            </div>
          </details>
        ))}
      </section>

      <section>
        <h3>Selection</h3>
        <Properties />
      </section>

      <section>
        <h3>Project</h3>
        <div className="tools">
          <button onClick={() => download(`${s.plan.name}.json`, new Blob([JSON.stringify(s.plan)], { type: 'application/json' }))}>Save file</button>
          <button onClick={() => fileRef.current?.click()}>Open file</button>
          <button onClick={exportPng}>Export PNG</button>
        </div>
        <div className="tools">
          <button onClick={() => s.loadPlan(samplePlan())}>Demo flat</button>
          <button onClick={() => s.loadPlan(emptyPlan())}>Blank plan</button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0]
            if (f) s.loadPlan(JSON.parse(await f.text()) as Plan)
            e.target.value = ''
          }}
        />
      </section>
    </aside>
  )
}
