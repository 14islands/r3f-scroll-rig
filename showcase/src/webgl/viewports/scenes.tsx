import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Environment, Lightformer, OrbitControls } from '@react-three/drei'
import {
  CanvasTexture,
  Color,
  LatheGeometry,
  MathUtils,
  Vector2,
  type Group,
  type Mesh,
  type MeshPhysicalMaterial,
} from 'three'

import { motion } from '../../canvas/motion'
import { palette } from '../../canvas/stage'
import { tween, easeOutExpo } from '../../canvas/tween'
import type { ViewportContentProps } from './ViewportFrame'

const bone = new Color('#e8e3d9')
const stone = new Color('#b9b4aa')

/** Scales the root in when the viewport becomes visible, so it doesn't pop. */
function useAppear(visible: boolean) {
  const root = useRef<Group>(null!)
  const state = useRef({ s: 0.0001 }).current
  useEffect(() => {
    if (visible) tween(state, 's', 1, { duration: 1.4, ease: easeOutExpo })
    else state.s = 0.0001
  }, [visible])
  useFrame(() => root.current?.scale.setScalar(MathUtils.lerp(0.86, 1, state.s)))
  return root
}

/** Lighting kept in each viewport's own scene: an environment made of light panels, no files to load. */
function Studio({ intensity = 1 }: { intensity?: number }) {
  return (
    <>
      <ambientLight intensity={0.25 * intensity} />
      <directionalLight position={[3, 5, 4]} intensity={1.6 * intensity} />
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={2.2} position={[0, 4, 4]} scale={[8, 2, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[-5, 1, -1]} rotation-y={Math.PI / 2} scale={[6, 4, 1]} />
        <Lightformer
          form="ring"
          intensity={3}
          color="#e4462c"
          position={[5, 2, -2]}
          rotation-y={-Math.PI / 2}
          scale={1.4}
        />
      </Environment>
    </>
  )
}

function shadowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(0,0,0,0.7)')
  grad.addColorStop(0.5, 'rgba(0,0,0,0.25)')
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  return new CanvasTexture(c)
}

/* A fluted vase: a lathe profile with radial grooves, so its rotation reads ---------------------------------------- */

function useVaseGeometry() {
  return useMemo(() => {
    const profile = [
      [0.0, 0.0],
      [0.3, 0.0],
      [0.34, 0.03],
      [0.4, 0.18],
      [0.47, 0.42],
      [0.5, 0.58],
      [0.46, 0.76],
      [0.33, 0.9],
      [0.22, 0.98],
      [0.2, 1.06],
      [0.23, 1.16],
      [0.24, 1.18],
      [0.21, 1.18],
      [0.18, 1.08],
      [0.0, 1.08],
    ].map(([x, y]) => new Vector2(x, y))
    const geometry = new LatheGeometry(profile, 160)
    const pos = geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const y = pos.getY(i)
      const z = pos.getZ(i)
      const angle = Math.atan2(z, x)
      // grooves fade out towards the foot and the neck
      const mask = MathUtils.smoothstep(y, 0.08, 0.3) * (1 - MathUtils.smoothstep(y, 0.78, 0.92))
      const k = 1 + 0.028 * mask * Math.pow(Math.abs(Math.cos(angle * 11)), 0.6)
      pos.setXYZ(i, x * k, y, z * k)
    }
    geometry.translate(0, -0.59, 0)
    geometry.computeVertexNormals()
    return geometry
  }, [])
}

export function VaseScene({ scale, scrollState, visible }: ViewportContentProps) {
  const root = useAppear(visible)
  const vase = useRef<Group>(null!)
  const geometry = useVaseGeometry()
  const shadow = useMemo(shadowTexture, [])
  const h = scale[1] * 0.62

  useFrame(() => {
    const p = scrollState.progress
    vase.current.rotation.y = p * Math.PI * 1.6
    vase.current.rotation.z = MathUtils.lerp(vase.current.rotation.z, -motion.norm * 0.12, 0.2)
  })

  return (
    <group ref={root}>
      <Studio />
      <group ref={vase} scale={h}>
        <mesh geometry={geometry}>
          <meshPhysicalMaterial color={bone} roughness={0.62} clearcoat={0.35} clearcoatRoughness={0.6} sheen={0.4} />
        </mesh>
      </group>
      <mesh position={[0, -h * 0.6, -0.01]} rotation-x={-Math.PI / 2} scale={[h * 0.95, h * 0.95, 1]}>
        <planeGeometry />
        <meshBasicMaterial map={shadow} transparent depthWrite={false} opacity={0.9} />
      </mesh>
    </group>
  )
}

/* A field of blocks: the same scene through a perspective and an orthographic camera ------------------------------ */

const blocks = Array.from({ length: 36 }, (_, i) => {
  const x = (i % 6) - 2.5
  const z = Math.floor(i / 6) - 2.5
  const h = 0.25 + Math.abs(Math.sin(x * 1.7 + z * 0.9) * Math.cos(z * 1.3)) * 1.6
  return { x, z, h, accent: i === 21 }
})

export function BlocksScene({ scale, scrollState, visible }: ViewportContentProps) {
  const root = useAppear(visible)
  const field = useRef<Group>(null!)
  const unit = Math.min(scale[0], scale[1]) / 9

  useFrame(() => {
    field.current.rotation.y = Math.PI / 4 + (scrollState.progress - 0.5) * 1.4
  })

  return (
    <group ref={root}>
      <ambientLight intensity={0.5} />
      <directionalLight position={[4, 8, 3]} intensity={2.2} />
      <directionalLight position={[-6, 2, -4]} intensity={0.4} color="#9aa3b5" />
      <group rotation-x={0.62}>
        <group ref={field} scale={unit}>
          {blocks.map((b, i) => (
            <mesh key={i} position={[b.x, b.h / 2 - 0.8, b.z]} scale={[0.82, b.h, 0.82]}>
              <boxGeometry />
              <meshStandardMaterial color={b.accent ? palette.accent : bone} roughness={0.8} />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  )
}

/* Pebbles: pointer events and OrbitControls inside a viewport ---------------------------------------------------- */

const pebbles = Array.from({ length: 7 }, (_, i) => ({
  name: `pebble ${String(i + 1).padStart(2, '0')}`,
  x: (i - 3) * 1.18 + (i % 2 ? 0.12 : -0.1),
  y: Math.sin(i * 2.1) * 0.35,
  s: [0.55 + (i % 3) * 0.1, 0.34 + (i % 2) * 0.08, 0.5],
  r: i * 0.9,
}))

export function PebbleScene({
  scale,
  track,
  visible,
  onHover,
}: ViewportContentProps & { onHover?: (name: string | null) => void }) {
  const root = useAppear(visible)
  const unit = scale[0] / 9.5
  return (
    <group ref={root}>
      <Studio intensity={0.9} />
      <group scale={unit}>
        {pebbles.map((p) => (
          <Pebble key={p.name} {...p} onHover={onHover} />
        ))}
      </group>
      <OrbitControls
        domElement={track.current}
        enableZoom={false}
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
      />
    </group>
  )
}

function Pebble({ name, x, y, s, r, onHover }: (typeof pebbles)[number] & { onHover?: (name: string | null) => void }) {
  const mesh = useRef<Mesh>(null!)
  const [hovered, setHovered] = useState(false)
  const [picked, setPicked] = useState(false)
  const k = useRef({ v: 0 }).current

  useEffect(() => tween(k, 'v', hovered || picked ? 1 : 0, { duration: 0.7 }), [hovered, picked])
  useFrame(() => {
    const m = mesh.current
    m.scale.set(s[0] * (1 + k.v * 0.18), s[1] * (1 + k.v * 0.18), s[2] * (1 + k.v * 0.18))
    ;(m.material as MeshPhysicalMaterial).color.copy(stone).lerp(palette.accent, picked ? 1 : k.v * 0.35)
  })

  return (
    <mesh
      ref={mesh}
      position={[x, y, 0]}
      rotation={[r, r * 0.6, r * 0.3]}
      onPointerOver={(e) => {
        e.stopPropagation()
        setHovered(true)
        onHover?.(name)
      }}
      onPointerOut={() => {
        setHovered(false)
        onHover?.(null)
      }}
      onClick={(e) => {
        e.stopPropagation()
        setPicked((v) => !v)
      }}
    >
      <sphereGeometry args={[1, 48, 32]} />
      <meshPhysicalMaterial color={stone} roughness={0.45} clearcoat={0.6} clearcoatRoughness={0.3} />
    </mesh>
  )
}

/* A ring larger than its frame: margin lets it draw outside the element ------------------------------------------ */

export function RingScene({ scale, scrollState, visible }: ViewportContentProps) {
  const root = useAppear(visible)
  const ring = useRef<Group>(null!)
  const r = scale[1] * 0.62

  useFrame(() => {
    const p = scrollState.progress
    ring.current.rotation.x = 0.9 + p * 1.2
    ring.current.rotation.y = p * Math.PI
  })

  return (
    <group ref={root}>
      <Studio />
      <group ref={ring}>
        <mesh>
          <torusGeometry args={[r, r * 0.1, 48, 200]} />
          <meshPhysicalMaterial color={bone} roughness={0.35} metalness={0.1} clearcoat={0.8} />
        </mesh>
        <mesh rotation-x={Math.PI / 2}>
          <torusGeometry args={[r * 0.72, r * 0.035, 32, 160]} />
          <meshStandardMaterial color={palette.accent} roughness={0.5} />
        </mesh>
      </group>
    </group>
  )
}
