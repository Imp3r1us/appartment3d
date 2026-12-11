// The plan format shared by the browser app and the processing pipeline.
// All distances are in metres. The plan lives on the floor plane:
// x goes right, y goes "down" on the 2D plan (= +z in the 3D view).

export type Vec2 = [number, number]

export interface Wall {
  id: string
  a: Vec2
  b: Vec2
  thickness: number
  height: number
}

export type OpeningType = 'door' | 'window'

export interface Opening {
  id: string
  wallId: string
  type: OpeningType
  /** distance in metres from wall.a to the centre of the opening */
  offset: number
  width: number
  height: number
  /** height of the bottom edge above the floor (0 for doors) */
  sill: number
}

export interface FurnitureItem {
  id: string
  catalogId: string
  name: string
  x: number
  y: number
  /** rotation in degrees, clockwise on the 2D plan */
  rotation: number
  w: number
  d: number
  h: number
  color: string
}

export interface PointCloud {
  /** flat array x,y,z (plan coordinates, z = height) */
  positions: number[]
  /** flat array r,g,b in 0..1, optional */
  colors?: number[]
}

export interface Plan {
  version: 1
  name: string
  walls: Wall[]
  openings: Opening[]
  furniture: FurnitureItem[]
  pointCloud?: PointCloud
}

export const emptyPlan = (): Plan => ({
  version: 1,
  name: 'My apartment',
  walls: [],
  openings: [],
  furniture: [],
})
