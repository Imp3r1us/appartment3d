import type { Plan, Wall } from './types'

// A small two-room flat used as a demo before any video has been processed.
const T = 0.12
const H = 2.5
const w = (id: string, a: [number, number], b: [number, number], thickness = T): Wall => ({ id, a, b, thickness, height: H })

export const samplePlan = (): Plan => ({
  version: 1,
  name: 'Demo flat',
  walls: [
    w('w1', [0, 0], [7, 0], 0.2),
    w('w2', [7, 0], [7, 4.5], 0.2),
    w('w3', [7, 4.5], [0, 4.5], 0.2),
    w('w4', [0, 4.5], [0, 0], 0.2),
    w('w5', [4.2, 0], [4.2, 4.5]),
  ],
  openings: [
    { id: 'o1', wallId: 'w1', type: 'window', offset: 2.1, width: 1.4, height: 1.3, sill: 0.9 },
    { id: 'o2', wallId: 'w1', type: 'window', offset: 5.6, width: 1.2, height: 1.3, sill: 0.9 },
    { id: 'o3', wallId: 'w5', type: 'door', offset: 3.6, width: 0.83, height: 2.04, sill: 0 },
    { id: 'o4', wallId: 'w3', type: 'door', offset: 5.5, width: 0.9, height: 2.04, sill: 0 },
  ],
  furniture: [],
})
