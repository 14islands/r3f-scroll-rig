import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { useAsset, usePreloader, useScrollRig } from '@14islands/r3f-scroll-rig'
import { BoxGeometry, Color, MathUtils, ShaderMaterial, Vector3, type Group, type Mesh, type Texture } from 'three'

import { invalidate } from '../canvas/invalidate'
import { deferredImages } from '../canvas/Canvas'
import { palette, stage as page } from '../canvas/stage'
import { easeInOutCubic, tween } from '../canvas/tween'
import { chapters } from '../data/chapters'
import { images, large, type ImageId } from '../data/images'
import sizes from '../data/sizes.json'
import { isSmall } from '../hooks/device'
import { boxIn, type StageSceneProps } from './StageScene'

export type Weight = { id: ImageId; url: string; bytes: number; group: 'critical' | 'deferred' }
const weigh = (id: ImageId, group: Weight['group']): Weight => {
  const url = large(id)
  return { id, url, group, bytes: sizes[url.split('/').pop() as keyof typeof sizes] }
}
/** Every file of the manifest, heaviest first in each group */
export const weights: Weight[] = [
  ...chapters.map((c) => weigh(c.image, 'critical')).sort((a, b) => b.bytes - a.bytes),
  ...deferredImages.map((id) => weigh(id, 'deferred')).sort((a, b) => b.bytes - a.bytes),
]
export const HEAVIEST = Math.max(...weights.map((w) => w.bytes))
const COUNT = weights.length
const COLUMNS = isSmall ? 3 : 6
const ROWS = Math.ceil(COUNT / COLUMNS)

/** Outlines until the file is there, then filled from the bottom with the photo on the front */
class BoxMaterial extends ShaderMaterial {
  constructor() {
    super({
      uniforms: {
        uMap: { value: null as Texture | null },
        uImage: { value: 1 },
        uSize: { value: new Vector3(1, 1, 1) },
        uFill: { value: 0 },
        uLit: { value: 0 },
        uLine: { value: 0.01 }, // width of the outline, world units
        uOpacity: { value: 1 },
        uPaper: { value: new Color().copy(palette.paper) },
        uInk: { value: new Color().copy(palette.ink) },
        uAccent: { value: new Color().copy(palette.accent) },
      },
      vertexShader: /* glsl */ `
        uniform vec3 uSize;
        varying vec3 vP;
        varying vec3 vN;
        void main() {
          vP = position + 0.5;
          vN = normal;
          gl_Position = projectionMatrix * modelViewMatrix * vec4((position + vec3(0.0, 0.5, -0.5)) * uSize, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform float uImage;
        uniform vec3 uSize;
        uniform float uFill;
        uniform float uLit;
        uniform float uLine;
        uniform float uOpacity;
        uniform vec3 uPaper;
        uniform vec3 uInk;
        uniform vec3 uAccent;
        varying vec3 vP;
        varying vec3 vN;
        void main() {
          vec3 n = abs(vN);
          // distance to the edges of this face
          vec3 e = min(vP, 1.0 - vP) * uSize + n * 1e3;
          float line = 1.0 - smoothstep(uLine, uLine * 1.6, min(e.x, min(e.y, e.z)));
          vec3 col = uInk;
          float alpha = line * 0.55;
          if (vP.y < uFill || (vN.y > 0.5 && uFill > 0.999)) {
            alpha = 1.0;
            if (vN.z > 0.5) {
              float s = uSize.x / uSize.y;
              vec2 k = s > uImage ? vec2(1.0, uImage / s) : vec2(s / uImage, 1.0);
              col = texture2D(uMap, (vP.xy - 0.5) * k + 0.5).rgb;
            } else if (n.y > 0.5) {
              col = mix(uPaper, uInk, 0.05);
            } else {
              // the side of a stack of paper
              float sheets = step(0.5, fract(vP.y * uSize.y / (uLine * 5.0)));
              col = mix(uPaper, uInk, 0.26 + 0.14 * sheets);
            }
            // the layer that's being printed
            col = mix(col, uAccent, step(uFill - uLine * 3.0 / uSize.y, vP.y) * step(uFill, 0.999));
          }
          if (alpha < 0.02) discard;
          gl_FragColor = vec4(col, alpha * uOpacity);
          #include <colorspace_fragment>
        }`,
      transparent: true,
    })
  }
}

const smooth = MathUtils.smootherstep

/** 0 a bar chart, 1 boxes in the room, 2 a wall of photos */
export const phase = (p: number) => smooth(p, 0.14, 0.4) + smooth(p, 0.56, 0.86)

/**
 * The manifest to scale. Three layouts of the same boxes: a chart with the bytes of each file as its height, the chart
 * seen as the solid it is, and a wall where every photo gets the same size.
 */
export function Weights({
  stage,
  root,
  width,
  height,
  chart,
  wall,
}: StageSceneProps & { chart: RefObject<HTMLElement | null>; wall: RefObject<HTMLElement | null> }) {
  const { scaleMultiplier: unit } = useScrollRig()
  const turn = useRef<Group>(null!)
  const boxes = useRef<(Mesh | null)[]>([])
  const geometry = useMemo(() => new BoxGeometry(), [])
  const layout = useRef({ chart: { x: 0, y: 0, w: 1, h: 1 }, wall: { x: 0, y: 0, w: 1, h: 1 } }).current
  useEffect(() => () => geometry.dispose(), [geometry])

  useLayoutEffect(() => {
    if (!chart.current || !wall.current || !root.current) return
    for (const [key, el] of [
      ['chart', chart.current],
      ['wall', wall.current],
    ] as const) {
      const b = boxIn(el, root.current)
      layout[key] = { x: b.x * unit, y: b.y * unit, w: b.width * unit, h: b.height * unit }
    }
    invalidate()
  }, [width, height, unit])

  useFrame(() => {
    const p = stage.p
    const solid = smooth(p, 0.14, 0.4) * (1 - smooth(p, 0.56, 0.86)) // how much of a room there is
    const { chart: c, wall: w } = layout
    const orbit = MathUtils.clamp((p - 0.14) / 0.6, 0, 1)
    turn.current.rotation.set(solid * 0.42, -solid * MathUtils.lerp(0.95, 0.35, orbit), 0)
    turn.current.scale.setScalar(1 - solid * (isSmall ? 0.42 : 0.2))

    const step = c.w / COUNT
    const gap = isSmall ? 0.08 : 0.16
    const tileW = (w.w - gap * (COLUMNS - 1)) / COLUMNS
    const tileH = (w.h - gap * (ROWS - 1)) / ROWS
    boxes.current.forEach((box, i) => {
      if (!box) return
      const { bytes, group } = weights[i]
      // left to right, a little later each
      const k = smooth(p, 0.56 + (i / COUNT) * 0.14, 0.76 + (i / COUNT) * 0.14)
      const back = group === 'deferred' ? 1 : 0
      const [col, row] = [i % COLUMNS, Math.floor(i / COLUMNS)]
      const u = (box.material as BoxMaterial).uniforms
      const thick = step * 0.8
      u.uSize.value.set(
        MathUtils.lerp(step * 0.8, tileW, k),
        MathUtils.lerp((bytes / HEAVIEST) * c.h, tileH, k),
        MathUtils.lerp(thick * (0.02 + solid), 0.02, k)
      )
      box.position.set(
        MathUtils.lerp(c.x - c.w / 2 + step * (i + 0.5), w.x - w.w / 2 + tileW * (col + 0.5) + gap * col, k),
        MathUtils.lerp(c.y - c.h / 2, w.y + w.h / 2 - tileH * (row + 1) - gap * row, k) + Math.sin(k * Math.PI) * 0.5,
        // the two groups step apart, and the boxes jump over each other on the way to the wall
        -back * solid * step * 3 * (1 - k) + Math.sin(k * Math.PI) * 1.2
      )
      u.uLine.value = 0.011
      u.uOpacity.value = page.pageOpacity
      u.uLit.value = solid
    })
  })

  return (
    <group ref={turn}>
      {weights.map((weight, i) => (
        <Box key={weight.id} weight={weight} index={i} geometry={geometry} set={(el) => void (boxes.current[i] = el)} />
      ))}
    </group>
  )
}

function Box({
  weight,
  index,
  geometry,
  set,
}: {
  weight: Weight
  index: number
  geometry: BoxGeometry
  set: (el: Mesh | null) => void
}) {
  const material = useMemo(() => new BoxMaterial(), [])
  useEffect(() => () => material.dispose(), [material])
  // undefined until the file is there. No suspense: the outline is drawn meanwhile
  const texture = useAsset<Texture>(weight.url)
  const wasLoaded = useRef(usePreloader.getState().assets[weight.url]?.status === 'loaded').current
  useEffect(() => {
    if (!texture) return
    const u = material.uniforms
    u.uMap.value = texture
    u.uImage.value = images[weight.id].width / images[weight.id].height
    if (wasLoaded) u.uFill.value = 1
    else tween(u.uFill, 'value', 1, { duration: 1.1, delay: (index % 12) * 0.05, ease: easeInOutCubic })
    invalidate()
  }, [texture])
  return <mesh ref={set} geometry={geometry} material={material} frustumCulled={false} renderOrder={1} />
}
