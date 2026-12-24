import { Suspense, useEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { styles, useScrollRig, useWindowSize } from '@14islands/r3f-scroll-rig'
import { BufferAttribute, BufferGeometry, MathUtils, ShaderMaterial, type Group } from 'three'

import { Stage, type StageState } from '../../components/Stage'
import { DomImage } from '../../components/Figure'
import { FlatLitMaterial } from '../../webgl/FlatLit'
import { boxIn, type StageSceneProps } from '../../webgl/StageScene'
import { palette } from '../../canvas/stage'
import { easeInOutCubic } from '../../canvas/tween'
import { images, small, srcSet, type ImageId } from '../../data/images'
import s from './Layers.module.css'

const deg = MathUtils.degToRad
const ramp = (p: number, a: number, b: number) => easeInOutCubic(MathUtils.clamp((p - a) / (b - a), 0, 1))

/** How far the two layers are taken apart at a point of the scroll, and the angle they're seen from */
function pose(p: number, height: number) {
  const tilt = ramp(p, 0.08, 0.38) * (1 - ramp(p, 0.72, 0.96))
  const orbit = MathUtils.clamp((p - 0.3) / 0.5, 0, 1)
  return {
    tilt,
    x: tilt * 54, // degrees, CSS direction
    z: tilt * (-42 + orbit * 22),
    back: tilt * height * 1.15, // px
    up: tilt * height * 0.05,
    gap: tilt * height * 0.36,
  }
}

/**
 * The idea of the library as an exploded view. The section is an ordinary DOM layout with three photos drawn by the
 * canvas underneath. Scrolling tilts it: the DOM with a CSS 3D transform, the meshes with the same rotation in
 * three.js. `perspective` is the distance of the camera in px, so both sides project the same way and line up.
 */
export function Layers() {
  const sheet = useRef<HTMLDivElement>(null)
  const under = useRef<HTMLDivElement>(null)
  const steps = useRef<HTMLUListElement>(null)
  const slots = {
    wide: useRef<HTMLDivElement>(null),
    tall: useRef<HTMLDivElement>(null),
    dot: useRef<HTMLDivElement>(null),
  }
  const imgs = { wide: useRef<HTMLImageElement>(null), tall: useRef<HTMLImageElement>(null) }

  return (
    <Stage
      length={4}
      label="One DOM layer, one canvas layer"
      onProgress={(p) => (steps.current!.dataset.step = p < 0.24 ? '0' : p < 0.7 ? '1' : '2')}
      scene={(stage) => <LayersScene {...stage} sheet={sheet} under={under} slots={slots} imgs={imgs} />}
    >
      <div className={s.world}>
        <div ref={under} className={s.under}>
          <p className={`${s.name} t-h2`}>Canvas</p>
        </div>
        <div ref={sheet} className={`${s.sheet} grid`}>
          <p className={`${s.name} t-h2`}>DOM</p>
          <h2 className={`${s.title} t-h1`}>A page has two layers.</h2>
          <Slot slot={slots.wide} img={imgs.wide} image="oslo-white" className={s.wide} />
          <Slot slot={slots.tall} img={imgs.tall} image="concrete-geometric" className={s.tall} />
          <div className={s.side}>
            <div ref={slots.dot} className={`${s.dot} ${s.slot}`}>
              <span className={styles.hiddenWhenSmooth} />
            </div>
            <p className="t-body">
              This section is HTML and CSS. The two photos and the red dot are empty boxes in it. The canvas behind the
              page measures them and draws a mesh in each one.
            </p>
          </div>
        </div>
      </div>
      <ul ref={steps} className={`${s.steps} t-label`} data-step="0">
        <li>CSS places the boxes</li>
        <li>The canvas sits behind the page, at the same scroll position. It can hold anything three.js can draw.</li>
        <li>Seen from the front, nobody can tell</li>
      </ul>
    </Stage>
  )
}

type SlotProps = {
  slot: RefObject<HTMLDivElement | null>
  img: RefObject<HTMLImageElement | null>
  image: ImageId
  className: string
}
function Slot({ slot, img, image, className }: SlotProps) {
  return (
    <div ref={slot} className={`${className} ${s.slot}`}>
      <img
        ref={img}
        className={styles.hiddenWhenSmooth}
        src={small(image)}
        srcSet={srcSet(image)}
        sizes="50vw"
        alt={images[image].alt}
        decoding="async"
      />
    </div>
  )
}

type Slots = Record<'wide' | 'tall' | 'dot', RefObject<HTMLDivElement | null>>
type SceneProps = StageSceneProps & {
  sheet: RefObject<HTMLDivElement | null>
  under: RefObject<HTMLDivElement | null>
  slots: Slots
  imgs: Record<'wide' | 'tall', RefObject<HTMLImageElement | null>>
}

function LayersScene({ stage, root, width, height, sheet, under, slots, imgs }: SceneProps) {
  const { scaleMultiplier: unit } = useScrollRig()
  const viewport = useWindowSize()
  const camera = useThree((st) => st.camera)
  const group = useRef<Group>(null!)
  const layer = useRef<Group>(null!)
  const scroll = useStageScroll(stage)

  const boxes = useMemo(() => {
    const at = (el: RefObject<HTMLDivElement | null>) => {
      const b = boxIn(el.current!, root.current!, sheet.current)
      return { x: b.x * unit, y: b.y * unit, w: b.width * unit, h: b.height * unit }
    }
    return { wide: at(slots.wide), tall: at(slots.tall), dot: at(slots.dot) }
  }, [width, height, unit])

  const ball = useMemo(() => new FlatLitMaterial(palette.accent), [])
  const plane = useMemo(() => new LayerMaterial(), [])
  // from the corners of the boxes on the DOM layer to the corners of the meshes
  const lines = useMemo(() => {
    const points = Object.values(boxes).flatMap(({ x, y, w, h }) =>
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].flatMap(([i, j]) => {
        const corner = [x + (i * w) / 2, y + (j * h) / 2]
        return [...corner, 0, ...corner, 1]
      })
    )
    return new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(points), 3))
  }, [boxes])
  useEffect(() => () => [ball, plane].forEach((m) => m.dispose()), [ball, plane])
  useEffect(() => () => lines.dispose(), [lines])

  // leave the DOM flat when the canvas goes away
  useEffect(
    () => () => {
      ;[sheet.current, under.current].forEach((el) => el?.removeAttribute('style'))
      root.current?.style.removeProperty('--tilt')
    },
    []
  )

  useFrame(() => {
    const { tilt, x, z, back, up, gap } = pose(stage.p, height / unit)

    group.current.position.set(0, up * unit, -back * unit)
    group.current.rotation.set(-deg(x), 0, -deg(z)) // CSS has y pointing down
    layer.current.position.z = (-gap / 2) * unit
    layer.current.children[0].scale.z = Math.max(gap * unit, 1e-4)
    layer.current.children[0].visible = tilt > 0.001
    plane.uniforms.uOpacity.value = tilt
    ball.uniforms.uDepth.value = tilt

    if (!root.current || !sheet.current || !under.current) return // the scene outlives the page by a frame or two
    const css = root.current.style
    css.setProperty('--tilt', tilt.toFixed(3))
    css.setProperty('--eye', `${camera.position.z / unit}px`)
    css.setProperty('--eye-y', `${viewport.height / 2 - stage.top}px`)
    const turn = `translate3d(0, ${-up}px, ${-back}px) rotateX(${x}deg) rotateZ(${z}deg)`
    sheet.current.style.transform = tilt ? `${turn} translateZ(${gap / 2}px)` : ''
    under.current.style.transform = tilt ? `${turn} translateZ(${-gap / 2}px)` : ''
  })

  const { wide, tall, dot } = boxes
  return (
    <group ref={group}>
      <group ref={layer}>
        <lineSegments geometry={lines} renderOrder={3}>
          <lineBasicMaterial color={palette.accent} transparent toneMapped={false} />
        </lineSegments>
        <mesh material={plane} scale={[width, height, 1]} position-z={-0.02}>
          <planeGeometry />
        </mesh>
        {(['wide', 'tall'] as const).map((k) => (
          <group key={k} position={[boxes[k].x, boxes[k].y, 0]}>
            <Suspense fallback={null}>
              <DomImage
                img={imgs[k]}
                scale={[k === 'wide' ? wide.w : tall.w, k === 'wide' ? wide.h : tall.h, 1]}
                scrollState={scroll}
                inViewport
                bend={0}
                parallax={0.06}
              />
            </Suspense>
          </group>
        ))}
        <mesh material={ball} position={[dot.x, dot.y, 0]} scale={dot.w / 2} renderOrder={2}>
          <sphereGeometry args={[1, 48, 32]} />
        </mesh>
      </group>
    </group>
  )
}

/** The state of a stage in the shape the image materials read */
export function useStageScroll(stage: StageState) {
  const state = useRef({ inViewport: true, progress: 0.5, visibility: 0, viewport: 0 }).current
  useFrame(() => {
    state.progress = 0.25 + stage.p * 0.5
    state.visibility = stage.shown
    state.viewport = stage.p
  }, -1)
  return state
}

/** The canvas as a sheet: the twelve columns of the page, printed on it */
class LayerMaterial extends ShaderMaterial {
  constructor() {
    super({
      transparent: true,
      depthWrite: false,
      uniforms: { uOpacity: { value: 0 }, uInk: { value: palette.ink } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        uniform vec3 uInk;
        varying vec2 vUv;
        float line(float d, float w) { return 1.0 - smoothstep(0.0, w * 1.5, d); }
        void main() {
          float column = abs(fract(vUv.x * 12.0 + 0.5) - 0.5);
          vec2 edge = min(vUv, 1.0 - vUv);
          float a = 0.05 + 0.16 * line(column, fwidth(vUv.x) * 12.0);
          a = max(a, max(line(edge.x, fwidth(vUv.x)), line(edge.y, fwidth(vUv.y))));
          gl_FragColor = vec4(uInk, a * uOpacity);
          #include <colorspace_fragment>
        }`,
    })
  }
}
