import { Suspense, useEffect, useMemo, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useImageAsTexture, useScrollRig } from '@14islands/r3f-scroll-rig'
import type { ScrollState } from '@14islands/r3f-scroll-rig'
import { StickyScrollScene } from '@14islands/r3f-scroll-rig/powerups'
import {
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  MathUtils,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  type Texture,
} from 'three'

import { motion } from '../canvas/motion'
import { stage } from '../canvas/stage'
import { isSmall } from '../hooks/device'

const PRISMS = isSmall ? 9 : 24

/** Progress through the sticky phase of a sticky area: 0 when it starts sticking, 1 when it lets go */
export function stickyProgress(viewport: number, areaHeight: number, viewportHeight: number) {
  return MathUtils.clamp((viewport - 1) / Math.max(0.0001, areaHeight / viewportHeight - 1), 0, 1)
}

/** A prism with three sides, 1 wide and 1 high, turning around its own axis. One instance per slat. */
function prisms(count: number) {
  const apothem = 1 / (2 * Math.sqrt(3)) // from the axis to the middle of a side
  const position: number[] = []
  const normal: number[] = []
  const uv: number[] = []
  const face: number[] = []
  const index: number[] = []
  const corners: [number, number][] = []
  for (let f = 0; f < 3; f++) {
    // side f faces the camera when the prism has turned by -f * 120°
    const a = (f * Math.PI * 2) / 3
    const point = (x: number): [number, number] => [
      x * Math.cos(a) + apothem * Math.sin(a),
      -x * Math.sin(a) + apothem * Math.cos(a),
    ]
    const [l, r] = [point(-0.5), point(0.5)]
    corners.push(l)
    const n = position.length / 3
    for (const [[x, z], u, v] of [
      [l, 0, 0],
      [r, 1, 0],
      [l, 0, 1],
      [r, 1, 1],
    ] as [[number, number], number, number][]) {
      position.push(x, v - 0.5, z)
      normal.push(Math.sin(a), 0, Math.cos(a))
      uv.push(u, v)
      face.push(f)
    }
    index.push(n, n + 1, n + 2, n + 2, n + 1, n + 3)
  }
  // lids
  for (const v of [0, 1]) {
    const n = position.length / 3
    corners.forEach(([x, z]) => {
      position.push(x, v - 0.5, z)
      normal.push(0, v ? 1 : -1, 0)
      uv.push(0, 0)
      face.push(-1)
    })
    index.push(...(v ? [n, n + 1, n + 2] : [n, n + 2, n + 1]))
  }
  const geometry = new InstancedBufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geometry.setAttribute('aFace', new Float32BufferAttribute(face, 1))
  geometry.setAttribute(
    'aSlat',
    new InstancedBufferAttribute(new Float32Array(Array.from({ length: count }, (_, i) => i)), 1)
  )
  geometry.setIndex(index)
  geometry.instanceCount = count
  return geometry
}

class BillboardMaterial extends ShaderMaterial {
  constructor() {
    super({
      uniforms: {
        uMaps: { value: [null, null, null] as (Texture | null)[] },
        uImages: { value: [new Vector2(1, 1), new Vector2(1, 1), new Vector2(1, 1)] },
        uSize: { value: new Vector2(1, 1) },
        uCount: { value: PRISMS },
        uTurn: { value: 0 }, // 0..2, one unit per side
        uVelocity: { value: 0 },
        uOpacity: { value: 1 },
      },
      vertexShader: /* glsl */ `
        attribute float aFace;
        attribute float aSlat;
        uniform vec2 uSize;
        uniform float uCount;
        uniform float uTurn;
        uniform float uVelocity;
        varying vec2 vUv;
        varying vec3 vN;
        varying float vFace;
        void main() {
          float slat = (aSlat + 0.5) / uCount;
          float w = uSize.x / uCount;
          // the turn runs across the board as a wave, from left to right
          float turn = floor(uTurn);
          float local = clamp((uTurn - turn) * 1.7 - slat * 0.7, 0.0, 1.0);
          local = local * local * (3.0 - 2.0 * local);
          float angle = -(turn + local) * 2.0943951;
          angle += uVelocity * 0.5 * sin(slat * 9.0 + 0.6);
          mat2 r = mat2(cos(angle), -sin(angle), sin(angle), cos(angle));
          vec3 p = position;
          p.xz = r * (p.xz * w);
          p.x += (slat - 0.5) * uSize.x;
          p.y *= uSize.y;
          p.z += sin(local * 3.14159265) * w * 1.6 - w * 0.2886751;
          vN = normal;
          vN.xz = r * vN.xz;
          vUv = vec2((aSlat + uv.x) / uCount, uv.y);
          vFace = aFace;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMaps[3];
        uniform vec2 uImages[3];
        uniform vec2 uSize;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vN;
        varying float vFace;
        vec2 cover(vec2 uv, vec2 image) {
          float s = uSize.x / uSize.y;
          float i = image.x / image.y;
          vec2 k = s > i ? vec2(1.0, i / s) : vec2(s / i, 1.0);
          return (uv - 0.5) * k + 0.5;
        }
        void main() {
          vec3 col = vec3(0.06);
          if (vFace > 1.5) col = texture2D(uMaps[2], cover(vUv, uImages[2])).rgb;
          else if (vFace > 0.5) col = texture2D(uMaps[1], cover(vUv, uImages[1])).rgb;
          else if (vFace > -0.5) col = texture2D(uMaps[0], cover(vUv, uImages[0])).rgb;
          float front = clamp(vN.z, 0.0, 1.0);
          // full brightness facing the front, a glint on the way there
          col *= mix(0.18, 1.0, front * front);
          col += 0.5 * pow(clamp(dot(vN, normalize(vec3(0.55, 0.0, 0.84))), 0.0, 1.0), 60.0);
          gl_FragColor = vec4(col, uOpacity);
          #include <colorspace_fragment>
        }`,
      transparent: true,
    })
  }
}

/**
 * StickyScrollScene (powerups) keeps a mesh in place while its `position: sticky` element sticks. The children get the
 * scrollState of the whole sticky area. Here it turns a trivision billboard: three photos on the sides of 24 prisms.
 */
export function Billboard({ track, imgs }: { track: RefObject<HTMLElement>; imgs: RefObject<HTMLImageElement>[] }) {
  return (
    <StickyScrollScene track={track}>
      {(props: any) => (
        <Suspense fallback={null}>
          <Prisms imgs={imgs} {...props} />
        </Suspense>
      )}
    </StickyScrollScene>
  )
}

/** The turn at a point of the sticky progress: 0, 1 and 2 are photos, the rest is on the way */
export const turnAt = (t: number) => clamp01((t - 0.16) / 0.3) + clamp01((t - 0.56) / 0.3)
const clamp01 = (n: number) => MathUtils.clamp(n, 0, 1)

function Prisms({
  imgs,
  scale,
  parentScale,
  scrollState,
}: {
  imgs: RefObject<HTMLImageElement>[]
  scale: number[]
  parentScale: number[]
  scrollState: ScrollState
}) {
  const textures = [useImageAsTexture(imgs[0]), useImageAsTexture(imgs[1]), useImageAsTexture(imgs[2])]
  textures.forEach((texture) => (texture.colorSpace = SRGBColorSpace))
  const size = useThree((s) => s.size)
  const invalidate = useThree((s) => s.invalidate)
  const { scaleMultiplier } = useScrollRig()
  const geometry = useMemo(() => prisms(PRISMS), [])
  const material = useMemo(() => new BillboardMaterial(), [])
  const u = material.uniforms
  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material]
  )
  useEffect(() => {
    u.uMaps.value = textures
    textures.forEach((t, i) => {
      const image = t.image as { width: number; height: number }
      u.uImages.value[i].set(image.width, image.height)
    })
    invalidate()
  }, textures)

  useFrame(() => {
    const t = stickyProgress(scrollState.viewport, parentScale[1] / scaleMultiplier, size.height)
    u.uTurn.value = Math.min(1.9999, turnAt(t))
    // the last side has to come out at exactly 2
    if (turnAt(t) >= 2) u.uTurn.value = 2
    u.uVelocity.value = motion.norm
    u.uSize.value.set(scale[0], scale[1])
    u.uOpacity.value = stage.pageOpacity
  })

  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={1} />
}
