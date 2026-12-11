import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { catalog } from './plan/catalog'
import { uid } from './plan/geometry'
import { samplePlan } from './plan/sample'
import type { FurnitureItem, Opening, OpeningType, Plan, Vec2, Wall } from './plan/types'

export type Tool = 'select' | 'wall' | 'door' | 'window'
export type Selection = { kind: 'wall' | 'opening' | 'furniture'; id: string } | null

interface State {
  plan: Plan
  past: Plan[]
  future: Plan[]
  tool: Tool
  selection: Selection
  showPoints: boolean
  setTool: (t: Tool) => void
  select: (s: Selection) => void
  togglePoints: () => void
  /** apply a change; `record` = false for continuous drags (call commit() before) */
  update: (fn: (p: Plan) => Plan, record?: boolean) => void
  commit: () => void
  undo: () => void
  redo: () => void
  loadPlan: (p: Plan) => void
  addWall: (a: Vec2, b: Vec2) => string
  addOpening: (wallId: string, type: OpeningType, offset: number) => void
  addFurniture: (catalogId: string, at: Vec2) => void
  removeSelected: () => void
  patchWall: (id: string, patch: Partial<Wall>, record?: boolean) => void
  patchOpening: (id: string, patch: Partial<Opening>, record?: boolean) => void
  patchFurniture: (id: string, patch: Partial<FurnitureItem>, record?: boolean) => void
  rescale: (factor: number) => void
}

const MAX_HISTORY = 100

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      plan: samplePlan(),
      past: [],
      future: [],
      tool: 'select',
      selection: null,
      showPoints: true,
      setTool: (tool) => set({ tool }),
      select: (selection) => set({ selection }),
      togglePoints: () => set({ showPoints: !get().showPoints }),
      update: (fn, record = true) =>
        set((s) => ({
          plan: fn(s.plan),
          past: record ? [...s.past, s.plan].slice(-MAX_HISTORY) : s.past,
          future: record ? [] : s.future,
        })),
      commit: () => set((s) => ({ past: [...s.past, s.plan].slice(-MAX_HISTORY), future: [] })),
      undo: () =>
        set((s) => {
          const prev = s.past[s.past.length - 1]
          if (!prev) return s
          return { plan: prev, past: s.past.slice(0, -1), future: [s.plan, ...s.future], selection: null }
        }),
      redo: () =>
        set((s) => {
          const next = s.future[0]
          if (!next) return s
          return { plan: next, past: [...s.past, s.plan], future: s.future.slice(1), selection: null }
        }),
      loadPlan: (plan) => set((s) => ({ plan, past: [...s.past, s.plan].slice(-MAX_HISTORY), future: [], selection: null })),
      addWall: (a, b) => {
        const id = uid()
        get().update((p) => ({ ...p, walls: [...p.walls, { id, a, b, thickness: 0.12, height: 2.5 }] }))
        return id
      },
      addOpening: (wallId, type, offset) => {
        const id = uid()
        const o: Opening =
          type === 'door'
            ? { id, wallId, type, offset, width: 0.83, height: 2.04, sill: 0 }
            : { id, wallId, type, offset, width: 1.2, height: 1.25, sill: 0.95 }
        get().update((p) => ({ ...p, openings: [...p.openings, o] }))
        set({ selection: { kind: 'opening', id } })
      },
      addFurniture: (catalogId, at) => {
        const c = catalog.find((e) => e.id === catalogId)
        if (!c) return
        const id = uid()
        const item: FurnitureItem = { id, catalogId, name: c.name, x: at[0], y: at[1], rotation: 0, w: c.w, d: c.d, h: c.h, color: c.color }
        get().update((p) => ({ ...p, furniture: [...p.furniture, item] }))
        set({ selection: { kind: 'furniture', id }, tool: 'select' })
      },
      removeSelected: () => {
        const sel = get().selection
        if (!sel) return
        get().update((p) => {
          if (sel.kind === 'wall')
            return { ...p, walls: p.walls.filter((w) => w.id !== sel.id), openings: p.openings.filter((o) => o.wallId !== sel.id) }
          if (sel.kind === 'opening') return { ...p, openings: p.openings.filter((o) => o.id !== sel.id) }
          return { ...p, furniture: p.furniture.filter((f) => f.id !== sel.id) }
        })
        set({ selection: null })
      },
      patchWall: (id, patch, record = true) =>
        get().update((p) => ({ ...p, walls: p.walls.map((w) => (w.id === id ? { ...w, ...patch } : w)) }), record),
      patchOpening: (id, patch, record = true) =>
        get().update((p) => ({ ...p, openings: p.openings.map((o) => (o.id === id ? { ...o, ...patch } : o)) }), record),
      patchFurniture: (id, patch, record = true) =>
        get().update((p) => ({ ...p, furniture: p.furniture.map((f) => (f.id === id ? { ...f, ...patch } : f)) }), record),
      rescale: (k) =>
        get().update((p) => ({
          ...p,
          walls: p.walls.map((w) => ({ ...w, a: [w.a[0] * k, w.a[1] * k], b: [w.b[0] * k, w.b[1] * k], height: w.height * k })),
          openings: p.openings.map((o) => ({ ...o, offset: o.offset * k })),
          furniture: p.furniture.map((f) => ({ ...f, x: f.x * k, y: f.y * k })),
          pointCloud: p.pointCloud && { ...p.pointCloud, positions: p.pointCloud.positions.map((v) => v * k) },
        })),
    }),
    {
      name: 'appartment3d-plan',
      // point clouds can be large: keep the persisted copy small
      partialize: (s) => ({ plan: { ...s.plan, pointCloud: undefined }, showPoints: s.showPoints }),
    },
  ),
)
