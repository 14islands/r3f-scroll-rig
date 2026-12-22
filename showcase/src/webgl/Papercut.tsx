import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { useScrollRig } from '@14islands/r3f-scroll-rig'
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  MathUtils,
  ShaderMaterial,
  SRGBColorSpace,
  TextureLoader,
  type Group,
  type Texture,
} from 'three'

import { invalidate } from '../canvas/invalidate'
import ridges from '../data/ridges.json'
import { palette, stage as page } from '../canvas/stage'
import { images, large, small, type ImageId } from '../data/images'
import { isSmall } from '../hooks/device'
import { boxIn, type StageSceneProps } from './StageScene'
import type { RefObject } from 'react'

export const PHOTO: ImageId = 'mountain-fog'
const url = isSmall ? small(PHOTO) : large(PHOTO)
const RATIO = images[PHOTO].width / images[PHOTO].height
const N = ridges.near.length

/** Far to near. `line` is the ridge traced from the photo, y from its top. `z` is where the sheet goes. */
export const sheets = [
  { name: 'sky', z: 1, line: null },
  { name: 'far peaks', z: 0.76, line: ridges.far },
  { name: 'right slope', z: 0.5, line: ridges.side },
  { name: 'middle ridge', z: 0.26, line: ridges.mid },
  { name: 'near ridge', z: 0, line: ridges.near },
]

/**
 * A sheet of paper cut along a ridge, 1 high and as wide as the photo. `limit` is where the nearer sheets start: below
 * that the photo shows somebody else's mountain, so the shader carries on with the last pixels above it.
 */
function sheet(index: number) {
  const { line } = sheets[index]
  const nearer = sheets.slice(index + 1)
  const position: number[] = []
  const uv: number[] = []
  const limit: number[] = []
  const edge: number[] = []
  const edges: number[] = []
  const faces: number[] = []
  const thickness = 0.012
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1)
    const top = line ? Math.min(1, line[i]) : 0
    const l = Math.min(1.2, ...nearer.map((s) => s.line![i]))
    // front face, then the cut edge
    for (const [y, z, e] of [
      [top, 0, 0],
      [1, 0, 0],
      [top, 0, 1],
      [top, -thickness, 1],
    ]) {
      position.push((u - 0.5) * RATIO, 0.5 - y, z)
      uv.push(u, 1 - y)
      limit.push(1 - l)
      edge.push(e)
    }
    if (!i) continue
    const a = (i - 1) * 4
    const b = i * 4
    edges.push(a + 2, b + 2, a + 3, a + 3, b + 2, b + 3)
    faces.push(a, a + 1, b, b, a + 1, b + 1)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  geometry.setAttribute('aLimit', new BufferAttribute(new Float32Array(limit), 1))
  geometry.setAttribute('aEdge', new BufferAttribute(new Float32Array(edge), 1))
  geometry.setIndex([...edges, ...faces])
  return geometry
}

class SheetMaterial extends ShaderMaterial {
  constructor() {
    super({
      uniforms: {
        uMap: { value: null as Texture | null },
        uSpread: { value: 0 },
        uOpacity: { value: 1 },
        uFog: { value: 0 },
        uPaper: { value: new Color().copy(palette.paper) },
      },
      vertexShader: /* glsl */ `
        attribute float aLimit;
        attribute float aEdge;
        varying vec2 vUv;
        varying float vLimit;
        varying float vEdge;
        void main() {
          vUv = uv;
          vLimit = aLimit;
          vEdge = aEdge;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform float uSpread;
        uniform float uOpacity;
        uniform float uFog;
        uniform vec3 uPaper;
        varying vec2 vUv;
        varying float vLimit;
        varying float vEdge;
        void main() {
          float hidden = vLimit - vUv.y; // > 0 behind a nearer sheet
          float covered = smoothstep(-0.03, 0.0, hidden) * step(0.001, uSpread);
          vec2 uv = vec2(vUv.x, max(vUv.y, vLimit + 0.035 * covered));
          // blurrier the further it has to guess
          vec3 col = texture2D(uMap, uv, covered * 6.5).rgb;
          col = mix(col, vec3(0.62, 0.78, 0.85), clamp(hidden * 2.2, 0.0, 0.75));
          // the nearer sheet keeps the light off this one
          float shadow = uSpread * smoothstep(-0.05, 0.06, hidden) * (1.0 - smoothstep(0.04, 0.45, hidden));
          col *= mix(vec3(1.0), vec3(0.6, 0.77, 0.84), shadow);
          col = mix(col, uPaper, max(vEdge * uSpread, uFog));
          gl_FragColor = vec4(col, uOpacity);
          #include <colorspace_fragment>
        }`,
      transparent: true,
      side: DoubleSide,
      // drawn far to near (renderOrder), which is right as long as the camera is in front of the pile. With a depth
      // test the sheets would fight over the same plane while the photo is flat
      depthTest: false,
      depthWrite: false,
    })
  }
}

export type PapercutState = { spread: number; turn: number; fly: number; look: { x: number; y: number } }

const smooth = MathUtils.smootherstep
/** Where everything is at a point of the scroll. Shared with the labels in the DOM. */
export function papercutAt(p: number, state: PapercutState) {
  state.spread = smooth(p, 0.06, 0.24)
  state.turn = smooth(p, 0.24, 0.42) - smooth(p, 0.54, 0.7)
  state.fly = smooth(p, 0.62, 0.97)
}

/**
 * Five sheets, one texture. A sheet further away is larger by just as much as it's smaller to the camera, so from the
 * front the pile looks like the photo, whatever the distance between the sheets.
 */
export function Papercut({
  stage,
  root,
  width,
  height,
  frame,
  state,
}: StageSceneProps & { frame: RefObject<HTMLElement | null>; state: PapercutState }) {
  const { scaleMultiplier: unit } = useScrollRig()
  const D = useThree((s) => s.camera.position.z)
  const texture = useLoader(TextureLoader, url)
  texture.colorSpace = SRGBColorSpace
  const pivot = useRef<Group>(null!)
  const pile = useRef<Group>(null!)
  const box = useRef({ x: 0, y: 0, height: 1 }).current
  const parts = useMemo(() => sheets.map((_, i) => ({ geometry: sheet(i), material: new SheetMaterial() })), [])
  const eased = useRef({ x: 0, y: 0 }).current

  useEffect(
    () => () =>
      parts.forEach((part) => {
        part.geometry.dispose()
        part.material.dispose()
      }),
    [parts]
  )
  useLayoutEffect(() => {
    parts.forEach((part) => (part.material.uniforms.uMap.value = texture))
    if (!frame.current || !root.current) return
    const b = boxIn(frame.current, root.current)
    Object.assign(box, { x: b.x * unit, y: b.y * unit, height: b.height * unit })
    invalidate()
  }, [width, height, unit, texture])

  useFrame((three, delta) => {
    const dt = Math.min(delta, 1 / 30)
    eased.x = MathUtils.damp(eased.x, state.look.x, 4, dt)
    eased.y = MathUtils.damp(eased.y, state.look.y, 4, dt)
    if (Math.abs(eased.x - state.look.x) + Math.abs(eased.y - state.look.y) > 0.003) three.invalidate()

    papercutAt(stage.p, state)
    const { spread, turn, fly } = state
    const depth = height * 1.15
    const portrait = MathUtils.clamp(1.5 - width / height, 0, 1) // a phone has less room to turn in
    const center = smooth(Math.max(turn, fly * 2), 0, 1)
    const x = box.x * (1 - center)
    const y = box.y * (1 - center)

    pivot.current.position.set(x, y, -depth * 0.5 * spread)
    pivot.current.rotation.set(
      turn * 0.3 + eased.y * 0.05 * spread,
      -turn * (0.82 - portrait * 0.2) + eased.x * 0.08 * spread,
      0
    )
    pivot.current.scale.setScalar(1 - turn * (0.3 + portrait * 0.18) + fly * 0.4)
    pile.current.position.z = depth * 0.5 * spread + fly * D * 1.02

    pile.current.children.forEach((child, i) => {
      const z = -sheets[i].z * depth * spread
      const k = (D - z) / D
      // larger about the axis of the camera, which isn't the middle of the photo
      child.position.set(x * (k - 1), y * (k - 1), z)
      child.scale.setScalar(k * box.height)
      const u = parts[i].material.uniforms
      const near = D - pile.current.position.z - z - pivot.current.position.z // distance to the camera
      u.uSpread.value = spread
      u.uFog.value = smooth(stage.p, 0.8, 0.93)
      u.uOpacity.value = page.pageOpacity * MathUtils.smoothstep(near, D * 0.06, D * 0.32)
      child.visible = near > D * 0.05
    })
  })

  return (
    <group ref={pivot}>
      <group ref={pile}>
        {parts.map((part, i) => (
          <mesh
            key={i}
            geometry={part.geometry}
            material={part.material}
            renderOrder={1 + i * 0.1}
            frustumCulled={false}
          />
        ))}
      </group>
    </group>
  )
}
