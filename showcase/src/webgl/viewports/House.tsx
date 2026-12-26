import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  ExtrudeGeometry,
  MathUtils,
  MeshLambertMaterial,
  Shape,
  SphereGeometry,
  Vector3,
  type PerspectiveCamera,
} from 'three'

import { palette } from '../../canvas/stage'
import { isTouch } from '../../hooks/device'
import type { StageState } from '../../components/Stage'

const rad = MathUtils.degToRad

/* The drawings --------------------------------------------------------------------------------------------------- */

/**
 * A view of the model. The camera is always a perspective camera. What makes a drawing flat is the lens: at 1° it stands
 * hundreds of units away and lines stay parallel. `w` and `h` are what has to fit in the frame, in the plane of the
 * target, so changing `fov` alone is a dolly zoom: the subject keeps its size while the space behind it opens up.
 */
type View = {
  at: number // scroll progress
  target: [number, number, number]
  azimuth: number // degrees
  elevation: number
  fov: number
  w: number
  h: number
  lit: number // 0 flat colour, 1 sunlight
}

export const views: View[] = [
  { at: 0, target: [0.75, 4.9, 0], azimuth: 0, elevation: 0, fov: 1, w: 17.6, h: 12.4, lit: 0 },
  { at: 0.1, target: [0.75, 4.9, 0], azimuth: 0, elevation: 0, fov: 1, w: 17.6, h: 12.4, lit: 0 },
  { at: 0.3, target: [0, 1.6, -7], azimuth: 34, elevation: 31, fov: 1, w: 27, h: 26, lit: 0.8 },
  { at: 0.4, target: [0, 1.6, -7], azimuth: 44, elevation: 33, fov: 1, w: 27, h: 26, lit: 0.8 },
  { at: 0.56, target: [0.2, 3.2, -4], azimuth: 24, elevation: 7, fov: 58, w: 13, h: 12, lit: 1 },
  { at: 0.67, target: [1.6, 2.1, -3.5], azimuth: 2, elevation: 1, fov: 62, w: 3, h: 5.4, lit: 1 },
  // through the first arch, then up at the sun
  { at: 0.74, target: [1.5, 2.1, -9.5], azimuth: 4, elevation: -2, fov: 62, w: 3, h: 4.2, lit: 1 },
  { at: 0.82, target: [-3.3, 5.9, -12.5], azimuth: 24, elevation: -17, fov: 62, w: 5, h: 7.8, lit: 1 },
  { at: 0.95, target: [0, 0, -7.5], azimuth: 0, elevation: 90, fov: 1, w: 21, h: 30, lit: 0 },
  { at: 1, target: [0, 0, -7.5], azimuth: 0, elevation: 90, fov: 1, w: 21, h: 30, lit: 0 },
]

export const drawings = [
  { name: 'Elevation', at: 0, note: 'A 1° lens, very far away. It flattens everything.' },
  { name: 'Axonometric', at: 0.35, note: 'Same lens, camera moved. Lines stay parallel.' },
  { name: 'Perspective', at: 0.6, note: 'fov 60°, a few steps away. Walk in.' },
  { name: 'Plan', at: 0.98, note: 'Straight down, 1° again.' },
] as const

const ease = (t: number) => t * t * (3 - 2 * t)

export type Lens = { fov: number; distance: number }

/** The view at a point of the scroll, written to the camera */
function place(camera: PerspectiveCamera, p: number, lens: Lens, dx = 0, dy = 0) {
  let i = 1
  while (i < views.length - 1 && p > views[i].at) i++
  const a = views[i - 1]
  const b = views[i]
  const t = ease(MathUtils.clamp((p - a.at) / (b.at - a.at), 0, 1))
  const mix = (k: 'azimuth' | 'elevation' | 'lit') => MathUtils.lerp(a[k], b[k], t)

  // zooming is a ratio: ease the logarithm, or all of it happens in the first moment
  const tan = Math.exp(MathUtils.lerp(Math.log(Math.tan(rad(a.fov / 2))), Math.log(Math.tan(rad(b.fov / 2))), t))
  const fit = (v: View) => Math.max(v.h, v.w / camera.aspect)
  const frame = Math.exp(MathUtils.lerp(Math.log(fit(a)), Math.log(fit(b)), t))
  const distance = frame / 2 / tan

  const az = rad(mix('azimuth') + dx)
  const el = rad(mix('elevation') + dy)
  // position and up vector from the angles: no lookAt, so looking straight down is a view like any other
  const dir = new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))
  camera.up.set(-Math.sin(az) * Math.sin(el), Math.cos(el), -Math.cos(az) * Math.sin(el))
  const target = new Vector3(...a.target).lerp(new Vector3(...b.target), t)
  camera.position.copy(target).addScaledVector(dir, distance)
  camera.lookAt(target)
  camera.fov = MathUtils.radToDeg(Math.atan(tan)) * 2
  camera.near = Math.max(0.05, distance - 60)
  camera.far = distance + 80
  camera.updateMatrixWorld()
  lens.fov = camera.fov
  lens.distance = distance
  return mix('lit')
}

/* The material --------------------------------------------------------------------------------------------------- */

const lit = { value: 0 }
const paper = palette.paper
const ink = palette.ink
const grey = new Color('#8f8d87')
const shade = new Color('#cfcabf')

/** Lambert with one colour for what faces the front or side and another for what faces up, faded in from flat colour */
function model(front: Color, side: Color, top: Color, sun = paper) {
  const material = new MeshLambertMaterial()
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uLit: lit,
      uFront: { value: front },
      uSide: { value: side },
      uTop: { value: top },
      uSun: { value: sun },
    })
    shader.vertexShader = shader.vertexShader.replace(
      'void main() {',
      'varying vec3 vFace;\nvoid main() {\n  vFace = normal;'
    )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        'uniform float uLit; uniform vec3 uSun; uniform vec3 uFront; uniform vec3 uSide; uniform vec3 uTop; varying vec3 vFace;\nvoid main() {'
      )
      .replace(
        '#include <color_fragment>',
        // the greys belong to the drawing: in the sun every wall is white
        `diffuseColor.rgb = vFace.y > 0.9 ? uTop : mix(uFront, uSide, smoothstep(0.7, 0.75, abs(vFace.x)));
        diffuseColor.rgb = mix(diffuseColor.rgb, uSun, uLit * (vFace.y > 0.9 ? 0.0 : 0.72));`
      )
      .replace(
        '#include <opaque_fragment>',
        'outgoingLight = mix(diffuseColor.rgb, outgoingLight, uLit);\n#include <opaque_fragment>'
      )
  }
  return material
}

/* The model ------------------------------------------------------------------------------------------------------ */

const STEPS = 12
const WALLS = [
  { z: -4, w: 1.05, h: 3.4 },
  { z: -9.5, w: 0.8, h: 2.7 },
  { z: -15, w: 0.56, h: 2 },
]
const COLUMNS = Array.from({ length: 5 }, (_, i) => ({ x: 5.4 + i * 0.75, z: 1.5 - i * 4 }))

/** A wall with an arched opening, `w` half the width of the opening and `h` where the arch starts */
function archWall(w: number, h: number) {
  const shape = new Shape()
  shape.moveTo(-2.6, 0)
  shape.lineTo(-w, 0)
  shape.lineTo(-w, h)
  shape.absarc(0, h, w, Math.PI, 0, true)
  shape.lineTo(w, 0)
  shape.lineTo(2.6, 0)
  shape.lineTo(2.6, 7.6)
  shape.lineTo(-2.6, 7.6)
  shape.closePath()
  return new ExtrudeGeometry(shape, { depth: 0.8, bevelEnabled: false, curveSegments: 32 })
}

type Props = {
  stage: StageState
  camera: PerspectiveCamera
  lens: Lens
  pointer: { x: number; y: number }
}

/**
 * From the front: stairs that lead to a wall, five bars, a sun. Every part is somewhere else in depth. From above the
 * same parts make another picture. Fronts and tops have their own colours, so both drawings are posters.
 */
export function House({ stage, camera, lens, pointer }: Props) {
  const sun = useMemo(() => {
    const light = new DirectionalLight('#fff3e2', 3)
    light.castShadow = true
    light.shadow.mapSize.setScalar(isTouch ? 1024 : 2048)
    Object.assign(light.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 70 })
    light.shadow.bias = -0.0006
    light.shadow.normalBias = 0.04
    light.shadow.radius = 3
    light.target.position.set(0, 0, -7)
    return light
  }, [])

  const parts = useMemo(
    () => ({
      box: new BoxGeometry(1, 1, 1),
      column: new CylinderGeometry(0.17, 0.17, 6.6, 24),
      sphere: new SphereGeometry(1.75, 64, 48),
      walls: WALLS.map((wall) => archWall(wall.w, wall.h)),
      white: model(paper, shade, ink),
      stairs: [model(paper, shade, ink), model(paper, shade, grey)],
      wallTones: [model(shade, paper, ink), model(grey, shade, ink), model(new Color('#5f5d59'), shade, ink)],
      red: model(palette.accent, palette.accent, palette.accent, palette.accent),
      ground: model(paper, shade, paper),
    }),
    []
  )
  useEffect(
    () => () => {
      Object.values(parts)
        .flat()
        .forEach((part) => part.dispose())
      sun.dispose()
    },
    [parts, sun]
  )

  const eased = useRef({ x: 0, y: 0 }).current
  useFrame((state, delta) => {
    const dt = Math.min(delta, 1 / 30)
    eased.x = MathUtils.damp(eased.x, pointer.x, 4, dt)
    eased.y = MathUtils.damp(eased.y, pointer.y, 4, dt)
    if (Math.abs(eased.x - pointer.x) + Math.abs(eased.y - pointer.y) > 0.003) state.invalidate()
    // the pointer only looks around where there's depth to see
    const p = stage.p
    const free = MathUtils.smoothstep(p, 0.14, 0.3) * (1 - MathUtils.smoothstep(p, 0.82, 0.93))
    lit.value = place(camera, p, lens, eased.x * 9 * free, -eased.y * 4 * free)
    // an afternoon passes on the way through
    const hour = MathUtils.lerp(-0.95, 0.75, p)
    sun.position.set(Math.sin(hour) * 26, 15 + Math.cos(hour) * 6, 17 - p * 8)
  })

  return (
    <>
      <hemisphereLight args={['#e6ebf5', '#8a7a6c', 1.5]} />
      <primitive object={sun} />
      <primitive object={sun.target} />

      <mesh
        geometry={parts.box}
        material={parts.ground}
        position={[0, -0.25, -7.5]}
        scale={[20, 0.5, 26]}
        receiveShadow
      />
      {Array.from({ length: STEPS }, (_, i) => {
        const h = (i + 1) * 0.36
        return (
          <mesh
            key={i}
            geometry={parts.box}
            material={parts.stairs[i % 2]}
            position={[-6.75 + i * 0.5, h / 2, 0.4]}
            scale={[0.5, h, 3.4]}
            castShadow
            receiveShadow
          />
        )
      })}
      {WALLS.map((wall, i) => (
        <mesh
          key={i}
          geometry={parts.walls[i]}
          material={parts.wallTones[i]}
          position={[1.6, 0, wall.z]}
          castShadow
          receiveShadow
        />
      ))}
      {COLUMNS.map(({ x, z }, i) => (
        <mesh key={i} geometry={parts.column} material={parts.white} position={[x, 3.3, z]} castShadow receiveShadow />
      ))}
      <mesh geometry={parts.sphere} material={parts.red} position={[-4.1, 6.6, -12.5]} castShadow />
    </>
  )
}

/** The elevation as an SVG, for a page without the canvas: the same numbers, one plane */
export function HouseDrawing({ className }: { className?: string }) {
  const arch = (w: number, h: number) => `M${1.6 - w} 0V${-h}A${w} ${w} 0 0 1 ${1.6 + w} ${-h}V0Z`
  return (
    <svg
      className={className}
      viewBox="-9 -10.1 19 11.4"
      role="img"
      aria-label="Elevation: stairs, a wall with an arch, five columns and a red sun"
    >
      <circle cx={-4.1} cy={-6.6} r={1.75} fill="var(--red)" />
      <rect x={-10} y={0} width={20} height={0.5} fill="var(--paper)" />
      <path d={`M-1 0V-7.6H4.2V0Z ${arch(WALLS[0].w, WALLS[0].h)}`} fill="#cfcabf" fillRule="evenodd" />
      <path d={`${arch(WALLS[0].w, WALLS[0].h)} ${arch(WALLS[1].w, WALLS[1].h)}`} fill="#8f8d87" fillRule="evenodd" />
      <path d={`${arch(WALLS[1].w, WALLS[1].h)} ${arch(WALLS[2].w, WALLS[2].h)}`} fill="#5f5d59" fillRule="evenodd" />
      {Array.from({ length: STEPS }, (_, i) => (
        <rect key={i} x={-7 + i * 0.5} y={-(i + 1) * 0.36} width={0.51} height={(i + 1) * 0.36} fill="var(--paper)" />
      ))}
      {COLUMNS.map(({ x }) => (
        <rect key={x} x={x - 0.17} y={-6.6} width={0.34} height={6.6} fill="var(--paper)" />
      ))}
    </svg>
  )
}
