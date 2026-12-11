import { OrbitControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { planBounds, wallAngle, wallPieces } from '../plan/geometry'
import type { FurnitureItem, Wall } from '../plan/types'
import { useStore } from '../store'

// Plan (x, y) maps to 3D (x, z); height is +y.

function WallMesh({ wall, selected }: { wall: Wall; selected: boolean }) {
  const openings = useStore((s) => s.plan.openings)
  const pieces = wallPieces(wall, openings)
  const ang = -wallAngle(wall)
  return (
    <group position={[wall.a[0], 0, wall.a[1]]} rotation={[0, ang, 0]}>
      {pieces.map(([s, e, b, t], i) => (
        <mesh key={i} position={[(s + e) / 2, (b + t) / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[e - s, t - b, wall.thickness]} />
          <meshStandardMaterial color={selected ? '#9cc3ff' : '#eeeae4'} />
        </mesh>
      ))}
    </group>
  )
}

function Furniture({ f, selected }: { f: FurnitureItem; selected: boolean }) {
  const select = useStore((s) => s.select)
  return (
    <mesh
      position={[f.x, f.h / 2, f.y]}
      rotation={[0, (-f.rotation * Math.PI) / 180, 0]}
      castShadow
      receiveShadow
      onClick={(e) => {
        e.stopPropagation()
        select({ kind: 'furniture', id: f.id })
      }}
    >
      <boxGeometry args={[f.w, f.h, f.d]} />
      <meshStandardMaterial color={f.color} emissive={selected ? '#2a5bd7' : '#000000'} emissiveIntensity={selected ? 0.35 : 0} />
    </mesh>
  )
}

function Points() {
  const pc = useStore((s) => s.plan.pointCloud)
  const show = useStore((s) => s.showPoints)
  const geom = useMemo(() => {
    if (!pc) return null
    const g = new THREE.BufferGeometry()
    const n = pc.positions.length / 3
    const pos = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      pos[i * 3] = pc.positions[i * 3]
      pos[i * 3 + 1] = pc.positions[i * 3 + 2]
      pos[i * 3 + 2] = pc.positions[i * 3 + 1]
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    if (pc.colors) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pc.colors), 3))
    return g
  }, [pc])
  if (!geom || !show) return null
  return (
    <points geometry={geom}>
      <pointsMaterial size={0.02} vertexColors={!!pc?.colors} color={pc?.colors ? undefined : '#888'} />
    </points>
  )
}

export function View3D() {
  const plan = useStore((s) => s.plan)
  const selection = useStore((s) => s.selection)
  const b = planBounds(plan.walls, [], 0)
  const cx = (b.minX + b.maxX) / 2
  const cz = (b.minY + b.maxY) / 2
  // portrait screens (phones) need the camera further back to see the whole flat
  const size = Math.max(b.maxX - b.minX, b.maxY - b.minY, 4) * (window.innerWidth < window.innerHeight ? 1.8 : 1)
  // The Canvas key remounts it (and so re-frames the camera) when another plan is loaded.
  return (
    <Canvas key={plan.walls[0]?.id ?? 'empty'} shadows camera={{ position: [cx + size * 0.5, size * 1.2, cz + size * 1.3], fov: 45 }}>
      <color attach="background" args={['#f6f5f2']} />
      <ambientLight intensity={0.6} />
      <directionalLight position={[cx + 5, 10, cz + 4]} intensity={1.2} castShadow shadow-mapSize={[2048, 2048]}>
        <orthographicCamera attach="shadow-camera" args={[-size, size, size, -size, 0.1, 50]} />
      </directionalLight>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, 0, cz]} receiveShadow>
        <planeGeometry args={[size + 4, size + 4]} />
        <meshStandardMaterial color="#d8cbb8" />
      </mesh>
      {plan.walls.map((w) => (
        <WallMesh key={w.id} wall={w} selected={selection?.kind === 'wall' && selection.id === w.id} />
      ))}
      {plan.furniture.map((f) => (
        <Furniture key={f.id} f={f} selected={selection?.kind === 'furniture' && selection.id === f.id} />
      ))}
      <Points />
      <OrbitControls target={[cx, 0.8, cz]} maxPolarAngle={Math.PI / 2 - 0.05} />
    </Canvas>
  )
}
