import { Suspense, useEffect, useMemo, useRef, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useFrame, useLoader } from '@react-three/fiber'
import { ScrollScene, UseCanvas, styles, useScrollRig, useTracker, useWindowSize } from '@14islands/r3f-scroll-rig'
import type { ScrollState } from '@14islands/r3f-scroll-rig'
import { MathUtils, SRGBColorSpace, TextureLoader } from 'three'

import { invalidate } from '../../canvas/invalidate'
import { WindowMaterial } from '../../webgl/WindowMaterial'
import { images, large, small, type ImageId } from '../../data/images'
import { stage } from '../../canvas/stage'
import { easeInOutCubic } from '../../canvas/tween'
import { isSmall, isTouch } from '../../hooks/device'
import s from './Windows.module.css'

const VIEW: ImageId = 'blacksand-mountains'
const url = isSmall ? small(VIEW) : large(VIEW)

// left, top, width, height: % of the wall's width, vh, % and vh. Plain CSS, nothing the canvas knows about
const layout = isSmall
  ? [
      [4, 42, 58, 34],
      [68, 58, 28, 48],
      [4, 92, 40, 20],
      [34, 124, 62, 40],
      [4, 150, 22, 56],
      [40, 180, 56, 26],
      [4, 222, 92, 30],
    ]
  : [
      [54, 6, 18, 62],
      [77, 24, 20, 26],
      [38, 82, 34, 30],
      [3, 96, 26, 78],
      [77, 66, 20, 88],
      [36, 130, 34, 62],
      [3, 202, 48, 34],
      [58, 222, 39, 52],
    ]

/**
 * On touch the canvas travels with the page between two frames (see Canvas.tsx). That keeps the openings on their
 * elements, but a landscape drawn into them would travel along and snap back in every frame. So there the canvas cuts
 * holes, and the browser holds the photo still behind it.
 */
const cutHoles = isTouch && CSS.supports('overflow', 'clip')

const eye = { x: 0, y: 0, tx: 0, ty: 0 }

/** A wall of openings. Each is one element and one ScrollScene, and all of them look out on the same landscape. */
export function Windows() {
  const wall = useRef<HTMLDivElement>(null)
  const { hasSmoothScrollbar } = useScrollRig()
  useEffect(() => () => void Object.assign(eye, { x: 0, y: 0, tx: 0, ty: 0 }), [])
  const look = (e: React.PointerEvent) => {
    if (isTouch) return
    eye.tx = (e.clientX / window.innerWidth) * 2 - 1
    eye.ty = 1 - (e.clientY / window.innerHeight) * 2
    invalidate()
  }
  return (
    <section ref={wall} className={s.wall} onPointerMove={look}>
      <div className={`${s.text} ${s.first}`}>
        <h2 className="t-h1">Cut holes in the page.</h2>
        <p className="t-body">
          {layout.length} divs, placed with CSS. A ScrollScene keeps an opening on each of them while the page moves.
          The landscape behind is one photo that never does.
        </p>
      </div>
      {layout.map((box, i) => (
        <Window key={i} box={box} index={i} />
      ))}
      {cutHoles && hasSmoothScrollbar && <Landscape wall={wall as RefObject<HTMLElement>} />}
    </section>
  )
}

// px. The lens effect moves the edges of the openings while the page scrolls: the photo is a little larger than them
const LENS = 24

/**
 * The photo behind the canvas, only where the openings are: if a flick outruns the canvas, the page still looks right.
 * It lives in the body, because everything on the page is above the canvas.
 */
function Landscape({ wall }: { wall: RefObject<HTMLElement> }) {
  const { rect } = useTracker(wall)
  if (!rect.width) return null
  return createPortal(
    <div className={s.behind} style={{ top: rect.top, left: rect.left, width: rect.width, height: rect.height }}>
      {layout.map(([left, top, width, height], i) => {
        const x = (left / 100) * rect.width - LENS
        return (
          <div
            key={i}
            className={s.hole}
            style={{
              left: x,
              top: `calc(${top}vh - ${LENS}px)`,
              width: (width / 100) * rect.width + LENS * 2,
              height: `calc(${height}vh + ${LENS * 2}px)`,
            }}
          >
            <div className={s.view} style={{ left: -rect.left - x }}>
              <img src={url} alt="" crossOrigin="anonymous" />
            </div>
          </div>
        )
      })}
    </div>,
    document.body
  )
}

function Window({ box: [left, top, width, height], index }: { box: number[]; index: number }) {
  const el = useRef<HTMLDivElement>(null)
  const { hasSmoothScrollbar } = useScrollRig()
  return (
    <div
      ref={el}
      className={s.window}
      style={{ left: `${left}%`, top: `${top}vh`, width: `${width}%`, height: `${height}vh` }}
      data-proxy="ScrollScene"
    >
      <img className={styles.hiddenWhenSmooth} src={url} alt={index ? '' : images[VIEW].alt} crossOrigin="anonymous" />
      <span className="t-label">
        {width}% × {height}vh
      </span>
      {hasSmoothScrollbar && (
        <UseCanvas>
          <WindowScene track={el as RefObject<HTMLElement>} />
        </UseCanvas>
      )}
    </div>
  )
}

function WindowScene({ track }: { track: RefObject<HTMLElement> }) {
  return (
    <ScrollScene track={track as any} inViewportMargin="10%">
      {({ scale, scrollState }) => (
        <Suspense fallback={null}>
          <Opening scale={scale} scrollState={scrollState} />
        </Suspense>
      )}
    </ScrollScene>
  )
}

function Opening({ scale, scrollState }: { scale: ArrayLike<number>; scrollState: ScrollState }) {
  const material = useMemo(() => new WindowMaterial(), [])
  // one texture for all openings: useLoader caches by URL
  const texture = useLoader(TextureLoader, url)
  texture.colorSpace = SRGBColorSpace
  const { scaleMultiplier: unit } = useScrollRig()
  const viewport = useWindowSize()
  const u = material.uniforms
  useEffect(() => () => material.dispose(), [material])
  useEffect(() => {
    u.uMap.value = texture
    u.uImage.value = images[VIEW].width / images[VIEW].height
    invalidate()
  }, [texture])

  useFrame((state, delta) => {
    // the first opening on screen moves the eye for all of them
    const dt = Math.min(delta, 1 / 30) / layout.length
    eye.x = MathUtils.damp(eye.x, eye.tx, 14, dt)
    eye.y = MathUtils.damp(eye.y, eye.ty, 14, dt)
    if (Math.abs(eye.x - eye.tx) + Math.abs(eye.y - eye.ty) > 0.002) state.invalidate()

    const [w, h] = [viewport.width * unit, viewport.height * unit]
    u.uSize.value.set(scale[0], scale[1])
    u.uView.value.set(w, h)
    // closer than the real camera: a steeper look into the wall
    u.uEye.value.set(eye.x * w * 0.35, eye.y * h * 0.35, state.camera.position.z * 0.42)
    u.uLook.value.set(eye.x * 0.012, eye.y * 0.012)
    u.uWall.value = Math.min(w, h * 1.4) * 0.1
    u.uOpen.value = easeInOutCubic(MathUtils.clamp(scrollState.visibility * 1.6, 0, 1))
    u.uOpacity.value = stage.pageOpacity
    u.uHole.value = cutHoles ? 1 : 0
    u.uBackground.value.copy(stage.bg)
  })

  return (
    <mesh material={material} scale={[scale[0], scale[1], 1]}>
      <planeGeometry />
    </mesh>
  )
}
