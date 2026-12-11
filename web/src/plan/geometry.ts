import type { Opening, Vec2, Wall } from './types'

export const sub = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]]
export const add = (a: Vec2, b: Vec2): Vec2 => [a[0] + b[0], a[1] + b[1]]
export const scale = (a: Vec2, s: number): Vec2 => [a[0] * s, a[1] * s]
export const len = (a: Vec2) => Math.hypot(a[0], a[1])
export const dist = (a: Vec2, b: Vec2) => len(sub(a, b))

export const wallLength = (w: Wall) => dist(w.a, w.b)

export const wallDir = (w: Wall): Vec2 => {
  const l = wallLength(w) || 1
  return scale(sub(w.b, w.a), 1 / l)
}

export const wallAngle = (w: Wall) => Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0])

/** Point on the wall's centre line at `offset` metres from a. */
export const pointOnWall = (w: Wall, offset: number): Vec2 => add(w.a, scale(wallDir(w), offset))

/** Project p onto segment a-b; returns offset along the wall (clamped) and distance. */
export function projectOnWall(w: Wall, p: Vec2) {
  const d = wallDir(w)
  const L = wallLength(w)
  const rel = sub(p, w.a)
  const t = Math.max(0, Math.min(L, rel[0] * d[0] + rel[1] * d[1]))
  const q = pointOnWall(w, t)
  return { offset: t, distance: dist(p, q), point: q }
}

/**
 * Split a wall into solid pieces around its openings, for the 3D view.
 * Each piece is [start, end, bottom, top] along the wall, in metres.
 */
export function wallPieces(w: Wall, openings: Opening[]): [number, number, number, number][] {
  const L = wallLength(w)
  const ops = openings
    .filter((o) => o.wallId === w.id)
    .map((o) => ({ ...o, s: Math.max(0, o.offset - o.width / 2), e: Math.min(L, o.offset + o.width / 2) }))
    .sort((p, q) => p.s - q.s)
  const pieces: [number, number, number, number][] = []
  let cursor = 0
  for (const o of ops) {
    if (o.s > cursor) pieces.push([cursor, o.s, 0, w.height])
    // below a window
    if (o.sill > 0) pieces.push([o.s, o.e, 0, o.sill])
    // above the opening
    const top = o.sill + o.height
    if (top < w.height) pieces.push([o.s, o.e, top, w.height])
    cursor = Math.max(cursor, o.e)
  }
  if (cursor < L) pieces.push([cursor, L, 0, w.height])
  return pieces.filter(([s, e, b, t]) => e - s > 1e-3 && t - b > 1e-3)
}

/** Snap a point to the nearest wall endpoint within `radius`, else to a grid. */
export function snapPoint(p: Vec2, walls: Wall[], radius: number, grid: number, ignoreId?: string): Vec2 {
  let best: Vec2 | null = null
  let bestD = radius
  for (const w of walls) {
    if (w.id === ignoreId) continue
    for (const e of [w.a, w.b]) {
      const d = dist(p, e)
      if (d < bestD) {
        bestD = d
        best = e
      }
    }
  }
  if (best) return [best[0], best[1]]
  return grid > 0 ? [Math.round(p[0] / grid) * grid, Math.round(p[1] / grid) * grid] : p
}

/** Corners of a rotated rectangle (furniture footprint) on the plan. */
export function footprint(x: number, y: number, w: number, d: number, rotationDeg: number): Vec2[] {
  const r = (rotationDeg * Math.PI) / 180
  const c = Math.cos(r)
  const s = Math.sin(r)
  return [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2],
  ].map(([px, py]) => [x + px * c - py * s, y + px * s + py * c] as Vec2)
}

/** Separating-axis test for two convex polygons. */
export function polygonsOverlap(p: Vec2[], q: Vec2[]): boolean {
  for (const poly of [p, q]) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]
      const b = poly[(i + 1) % poly.length]
      const axis: Vec2 = [-(b[1] - a[1]), b[0] - a[0]]
      const proj = (pts: Vec2[]) => pts.map((v) => v[0] * axis[0] + v[1] * axis[1])
      const pp = proj(p)
      const qq = proj(q)
      if (Math.max(...pp) <= Math.min(...qq) + 1e-6 || Math.max(...qq) <= Math.min(...pp) + 1e-6) return false
    }
  }
  return true
}

/** Footprint of a wall as a thin rectangle. */
export function wallFootprint(w: Wall): Vec2[] {
  const d = wallDir(w)
  const n: Vec2 = [-d[1] * (w.thickness / 2), d[0] * (w.thickness / 2)]
  return [add(w.a, n), add(w.b, n), sub(w.b, n), sub(w.a, n)]
}

/** Bounding box of everything in the plan, with a margin. */
export function planBounds(walls: Wall[], extra: Vec2[] = [], margin = 1) {
  const pts = [...walls.flatMap((w) => [w.a, w.b]), ...extra]
  if (pts.length === 0) return { minX: -5, minY: -5, maxX: 5, maxY: 5 }
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  return {
    minX: Math.min(...xs) - margin,
    minY: Math.min(...ys) - margin,
    maxX: Math.max(...xs) + margin,
    maxY: Math.max(...ys) + margin,
  }
}

export const uid = () => Math.random().toString(36).slice(2, 10)
