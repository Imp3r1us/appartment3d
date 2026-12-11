import { useEffect, useMemo, useRef, useState } from 'react'
import type React from 'react'
import { footprint, planBounds, pointOnWall, polygonsOverlap, projectOnWall, snapPoint, wallAngle, wallFootprint, wallLength } from '../plan/geometry'
import type { Vec2 } from '../plan/types'
import { useStore } from '../store'

type Drag =
  | { kind: 'pan'; start: Vec2; vb0: ViewBox }
  | { kind: 'endpoint'; wallId: string; end: 'a' | 'b' }
  | { kind: 'wall'; wallId: string; start: Vec2; a0: Vec2; b0: Vec2 }
  | { kind: 'opening'; id: string }
  | { kind: 'furniture'; id: string; offset: Vec2 }
  | { kind: 'rotate'; id: string }
  | null

interface ViewBox {
  x: number
  y: number
  w: number
  h: number
}

const GRID = 0.05
const SNAP = 0.2

export function Plan2D() {
  const svgRef = useRef<SVGSVGElement>(null)
  const plan = useStore((s) => s.plan)
  const tool = useStore((s) => s.tool)
  const selection = useStore((s) => s.selection)
  const showPoints = useStore((s) => s.showPoints)
  const st = useStore.getState

  const [vb, setVb] = useState<ViewBox>(() => {
    const b = planBounds(plan.walls)
    return { x: b.minX, y: b.minY, w: b.maxX - b.minX, h: b.maxY - b.minY }
  })
  const [drag, setDrag] = useState<Drag>(null)
  const [wallStart, setWallStart] = useState<Vec2 | null>(null)
  const [cursor, setCursor] = useState<Vec2 | null>(null)
  const [widthPx, setWidthPx] = useState(1000)
  // active touch pointers, for two-finger pinch zoom / pan
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ dist: number; mid: Vec2; vb0: ViewBox } | null>(null)
  const touch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
  const handleR = touch ? 14 : 7

  useEffect(() => {
    const svg = svgRef.current!
    const ro = new ResizeObserver(() => {
      setWidthPx(svg.clientWidth || 1000)
      // keep the view's aspect equal to the element's, so 1 px is the same in x and y
      const aspect = (svg.clientHeight || 1) / (svg.clientWidth || 1)
      setVb((v) => {
        const h = v.w * aspect
        return { ...v, y: v.y + (v.h - h) / 2, h }
      })
    })
    ro.observe(svg)
    return () => ro.disconnect()
  }, [])

  const toPlan = (e: { clientX: number; clientY: number }): Vec2 => {
    const svg = svgRef.current!
    const pt = svg.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse())
    return [p.x, p.y]
  }

  // Zoom around the cursor with the wheel (non-passive listener so we can preventDefault).
  useEffect(() => {
    const svg = svgRef.current!
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const p = toPlan(e)
      const k = Math.exp(e.deltaY * 0.001)
      setVb((v) => ({ x: p[0] - (p[0] - v.x) * k, y: p[1] - (p[1] - v.y) * k, w: v.w * k, h: v.h * k }))
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [])

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return
      if (e.key === 'Escape') {
        setWallStart(null)
        st().select(null)
        st().setTool('select')
      }
      if (e.key === 'Delete' || e.key === 'Backspace') st().removeSelected()
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') (e.shiftKey ? st().redo : st().undo)()
      if ((e.ctrlKey || e.metaKey) && e.key === 'y') st().redo()
      if (e.key === 'r') {
        const s = st().selection
        if (s?.kind === 'furniture') {
          const f = st().plan.furniture.find((f) => f.id === s.id)
          if (f) st().patchFurniture(f.id, { rotation: (f.rotation + (e.shiftKey ? -90 : 90)) % 360 })
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [st])

  const fitView = () => {
    const extra = plan.furniture.map((f) => [f.x, f.y] as Vec2)
    const b = planBounds(plan.walls, extra)
    const svg = svgRef.current!
    const aspect = (svg.clientHeight || 1) / (svg.clientWidth || 1)
    let w = b.maxX - b.minX
    let h = b.maxY - b.minY
    if (h / w > aspect) w = h / aspect
    else h = w * aspect
    setVb({ x: (b.minX + b.maxX) / 2 - w / 2, y: (b.minY + b.maxY) / 2 - h / 2, w, h })
  }

  const nearestWall = (p: Vec2) => {
    let best: { id: string; offset: number; distance: number } | null = null
    for (const w of plan.walls) {
      const r = projectOnWall(w, p)
      if (!best || r.distance < best.distance) best = { id: w.id, offset: r.offset, distance: r.distance }
    }
    return best && best.distance < 0.5 ? best : null
  }

  const startPinch = () => {
    const [a, b] = [...pointers.current.values()]
    pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), mid: [(a.x + b.x) / 2, (a.y + b.y) / 2], vb0: vb }
    setDrag(null)
  }

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch') {
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pointers.current.size === 2) {
        startPinch()
        return
      }
    }
    const p = toPlan(e)
    if (e.button === 1 || e.button === 2 || (e.button === 0 && e.altKey)) {
      setDrag({ kind: 'pan', start: [e.clientX, e.clientY], vb0: vb })
      return
    }
    if (tool === 'wall') {
      const sp = snapPoint(p, plan.walls, SNAP, GRID)
      if (!wallStart) setWallStart(sp)
      else {
        if (Math.hypot(sp[0] - wallStart[0], sp[1] - wallStart[1]) > 0.05) st().addWall(wallStart, sp)
        setWallStart(sp)
      }
      return
    }
    if (tool === 'door' || tool === 'window') {
      const n = nearestWall(p)
      if (n) st().addOpening(n.id, tool, n.offset)
      return
    }
    // select tool on empty space: clear selection and start panning
    st().select(null)
    setDrag({ kind: 'pan', start: [e.clientX, e.clientY], vb0: vb })
  }

  const onPointerMove = (e: React.PointerEvent) => {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      const { dist: d0, mid: m0, vb0 } = pinch.current
      const svg = svgRef.current!
      const rect = svg.getBoundingClientRect()
      const mpp = vb0.w / rect.width // metres per pixel at pinch start
      const k = d0 / Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
      const mid: Vec2 = [(a.x + b.x) / 2, (a.y + b.y) / 2]
      // plan point under the starting midpoint stays under the fingers
      const anchor: Vec2 = [vb0.x + (m0[0] - rect.left) * mpp, vb0.y + (m0[1] - rect.top) * mpp]
      const w = vb0.w * k
      const h = vb0.h * k
      const mpp2 = mpp * k
      setVb({ x: anchor[0] - (mid[0] - rect.left) * mpp2, y: anchor[1] - (mid[1] - rect.top) * mpp2, w, h })
      return
    }
    const p = toPlan(e)
    setCursor(p)
    if (!drag) return
    const s = st()
    switch (drag.kind) {
      case 'pan': {
        const svg = svgRef.current!
        const k = drag.vb0.w / svg.clientWidth
        setVb({ ...drag.vb0, x: drag.vb0.x - (e.clientX - drag.start[0]) * k, y: drag.vb0.y - (e.clientY - drag.start[1]) * k })
        break
      }
      case 'endpoint': {
        const sp = snapPoint(p, s.plan.walls, SNAP, GRID, drag.wallId)
        s.patchWall(drag.wallId, { [drag.end]: sp }, false)
        break
      }
      case 'wall': {
        const dx = Math.round((p[0] - drag.start[0]) / GRID) * GRID
        const dy = Math.round((p[1] - drag.start[1]) / GRID) * GRID
        s.patchWall(drag.wallId, { a: [drag.a0[0] + dx, drag.a0[1] + dy], b: [drag.b0[0] + dx, drag.b0[1] + dy] }, false)
        break
      }
      case 'opening': {
        const o = s.plan.openings.find((o) => o.id === drag.id)
        const w = o && s.plan.walls.find((w) => w.id === o.wallId)
        if (o && w) {
          const L = wallLength(w)
          const off = Math.min(L - o.width / 2, Math.max(o.width / 2, projectOnWall(w, p).offset))
          s.patchOpening(o.id, { offset: Math.round(off / GRID) * GRID }, false)
        }
        break
      }
      case 'furniture': {
        const x = Math.round((p[0] - drag.offset[0]) / GRID) * GRID
        const y = Math.round((p[1] - drag.offset[1]) / GRID) * GRID
        s.patchFurniture(drag.id, { x, y }, false)
        break
      }
      case 'rotate': {
        const f = s.plan.furniture.find((f) => f.id === drag.id)
        if (f) {
          let deg = (Math.atan2(p[1] - f.y, p[0] - f.x) * 180) / Math.PI + 90
          deg = e.shiftKey ? deg : Math.round(deg / 15) * 15
          s.patchFurniture(f.id, { rotation: ((deg % 360) + 360) % 360 }, false)
        }
        break
      }
    }
  }

  const endPointer = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId)
    if (pointers.current.size < 2) pinch.current = null
    setDrag(null)
  }

  const startDrag = (d: NonNullable<Drag>, e: React.PointerEvent) => {
    e.stopPropagation()
    if (e.pointerType === 'touch') pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (d.kind !== 'pan') st().commit()
    ;(e.target as Element).setPointerCapture?.(e.pointerId)
    setDrag(d)
  }

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault()
    const id = e.dataTransfer.getData('text/catalog-id')
    if (id) st().addFurniture(id, toPlan(e))
  }

  // Furniture that collides with walls or other furniture is drawn in red.
  const collisions = useMemo(() => {
    const bad = new Set<string>()
    const fps = plan.furniture.map((f) => ({ id: f.id, poly: footprint(f.x, f.y, f.w, f.d, f.rotation) }))
    const wfps = plan.walls.map(wallFootprint)
    fps.forEach((a, i) => {
      if (wfps.some((w) => polygonsOverlap(a.poly, w))) bad.add(a.id)
      fps.slice(i + 1).forEach((b) => {
        if (polygonsOverlap(a.poly, b.poly)) {
          bad.add(a.id)
          bad.add(b.id)
        }
      })
    })
    return bad
  }, [plan.furniture, plan.walls])

  const points = useMemo(() => {
    const pc = plan.pointCloud
    if (!pc) return null
    const n = pc.positions.length / 3
    const step = Math.max(1, Math.floor(n / 20000))
    const pts: string[] = []
    for (let i = 0; i < n; i += step) pts.push(`M${pc.positions[i * 3].toFixed(3)} ${pc.positions[i * 3 + 1].toFixed(3)}h0`)
    return pts.join('')
  }, [plan.pointCloud])

  const px = vb.w / widthPx // metres per screen pixel (approximate: ignores letterboxing)
  const fontSize = 12 * px
  const isSel = (kind: string, id: string) => selection?.kind === kind && selection.id === id

  // grid lines every metre
  const grid: React.ReactElement[] = []
  for (let x = Math.floor(vb.x); x < vb.x + vb.w; x++) grid.push(<line key={`gx${x}`} x1={x} y1={vb.y} x2={x} y2={vb.y + vb.h} />)
  for (let y = Math.floor(vb.y); y < vb.y + vb.h; y++) grid.push(<line key={`gy${y}`} x1={vb.x} y1={y} x2={vb.x + vb.w} y2={y} />)

  const preview = tool === 'wall' && wallStart && cursor ? snapPoint(cursor, plan.walls, SNAP, GRID) : null

  return (
    <div className="plan2d">
      <svg
        ref={svgRef}
        viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        onPointerLeave={(e) => e.pointerType !== 'touch' && setDrag(null)}
        onContextMenu={(e) => e.preventDefault()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={onDrop}
        style={{ cursor: tool === 'select' ? (drag?.kind === 'pan' ? 'grabbing' : 'default') : 'crosshair' }}
      >
        <g className="grid" strokeWidth={px}>{grid}</g>

        {showPoints && points && <path d={points} className="points" strokeWidth={2.5 * px} strokeLinecap="round" />}

        {plan.walls.map((w) => {
          const poly = wallFootprint(w)
          const mid = pointOnWall(w, wallLength(w) / 2)
          const ang = (wallAngle(w) * 180) / Math.PI
          const flip = ang > 90 || ang < -90 ? 180 : 0
          return (
            <g key={w.id}>
              <polygon
                points={poly.map((p) => p.join(',')).join(' ')}
                className={isSel('wall', w.id) ? 'wall selected' : 'wall'}
                onPointerDown={(e) => {
                  if (tool !== 'select') return
                  st().select({ kind: 'wall', id: w.id })
                  startDrag({ kind: 'wall', wallId: w.id, start: toPlan(e), a0: w.a, b0: w.b }, e)
                }}
              />
              <text
                x={mid[0]}
                y={mid[1]}
                fontSize={fontSize}
                className="dim"
                transform={`rotate(${ang + flip} ${mid[0]} ${mid[1]}) translate(0 ${-(w.thickness / 2 + 4 * px)})`}
              >
                {wallLength(w).toFixed(2)} m
              </text>
            </g>
          )
        })}

        {plan.openings.map((o) => {
          const w = plan.walls.find((w) => w.id === o.wallId)
          if (!w) return null
          const c = pointOnWall(w, o.offset)
          const ang = (wallAngle(w) * 180) / Math.PI
          const t = w.thickness + 0.02
          return (
            <g
              key={o.id}
              transform={`translate(${c[0]} ${c[1]}) rotate(${ang})`}
              className={`opening ${o.type} ${isSel('opening', o.id) ? 'selected' : ''}`}
              onPointerDown={(e) => {
                if (tool !== 'select') return
                st().select({ kind: 'opening', id: o.id })
                startDrag({ kind: 'opening', id: o.id }, e)
              }}
            >
              <rect x={-o.width / 2} y={-t / 2} width={o.width} height={t} />
              {o.type === 'door' ? (
                <path d={`M${-o.width / 2} ${t / 2} v${o.width} A${o.width} ${o.width} 0 0 0 ${o.width / 2} ${t / 2}`} className="swing" />
              ) : (
                <line x1={-o.width / 2} x2={o.width / 2} y1={0} y2={0} className="glass" />
              )}
            </g>
          )
        })}

        {plan.furniture.map((f) => {
          const sel = isSel('furniture', f.id)
          return (
            <g
              key={f.id}
              transform={`translate(${f.x} ${f.y}) rotate(${f.rotation})`}
              className={`furniture ${sel ? 'selected' : ''} ${collisions.has(f.id) ? 'collides' : ''}`}
              onPointerDown={(e) => {
                if (tool !== 'select') return
                st().select({ kind: 'furniture', id: f.id })
                const p = toPlan(e)
                startDrag({ kind: 'furniture', id: f.id, offset: [p[0] - f.x, p[1] - f.y] }, e)
              }}
            >
              <rect x={-f.w / 2} y={-f.d / 2} width={f.w} height={f.d} fill={f.color} />
              {/* front edge marker */}
              <line x1={-f.w / 2} x2={f.w / 2} y1={f.d / 2} y2={f.d / 2} className="front" strokeWidth={3 * px} />
              <text x={0} y={0} fontSize={fontSize * 0.9} className="label">
                {f.name}
              </text>
              {sel && (
                <circle
                  cx={0}
                  cy={-f.d / 2 - (handleR + 12) * px}
                  r={(handleR - 1) * px}
                  className="rotate-handle"
                  onPointerDown={(e) => startDrag({ kind: 'rotate', id: f.id }, e)}
                />
              )}
            </g>
          )
        })}

        {selection?.kind === 'wall' &&
          plan.walls
            .filter((w) => w.id === selection.id)
            .flatMap((w) =>
              (['a', 'b'] as const).map((end) => (
                <circle
                  key={end}
                  cx={w[end][0]}
                  cy={w[end][1]}
                  r={handleR * px}
                  className="handle"
                  onPointerDown={(e) => startDrag({ kind: 'endpoint', wallId: w.id, end }, e)}
                />
              )),
            )}

        {wallStart && preview && (
          <g className="wall-preview">
            <line x1={wallStart[0]} y1={wallStart[1]} x2={preview[0]} y2={preview[1]} strokeWidth={0.12} />
            <text x={preview[0]} y={preview[1] - 10 * px} fontSize={fontSize} className="dim">
              {Math.hypot(preview[0] - wallStart[0], preview[1] - wallStart[1]).toFixed(2)} m
            </text>
          </g>
        )}
      </svg>
      <div className="plan-overlay">
        <button onClick={fitView}>Fit</button>
        <span>
          {tool === 'wall' && (wallStart ? 'Click to add the next corner, Esc to stop' : 'Click to place the first corner')}
          {(tool === 'door' || tool === 'window') && `Click on a wall to add a ${tool}`}
          {tool === 'select' && (touch ? 'Drag to move, pinch to zoom' : 'Drag to pan, wheel to zoom, R rotates, Del deletes')}
        </span>
      </div>
    </div>
  )
}
