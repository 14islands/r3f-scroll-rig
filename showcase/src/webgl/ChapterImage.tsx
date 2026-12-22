import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { UseCanvas, useAsset, useScrollRig, useTracker, useWindowSize } from '@14islands/r3f-scroll-rig'
import { MathUtils, type Group, type Texture } from 'three'

import { ImageMaterial } from './ImageMaterial'
import { boxIn } from './StageScene'
import { large } from '../data/images'
import type { Chapter } from '../data/chapters'
import type { StageContextValue } from '../components/Stage'
import { motion } from '../canvas/motion'
import { tween, isTweening, easeInOutCubic } from '../canvas/tween'

export type ChapterRole = 'thumb' | 'hero' | 'next'

type SharedProps = {
  track?: RefObject<HTMLElement | null> | Record<string, never>
  pinnedTo?: StageContextValue | null // the slot is inside a <Stage>
  role?: ChapterRole
  hovered?: boolean
  transitionState?: string
  transitionData?: { hero?: string } | null
}

const ROLE = {
  thumb: { grade: 0.92, parallax: 0.06, slats: 4 },
  hero: { grade: 0, parallax: 0.16, slats: 7 },
  next: { grade: 0.92, parallax: 0.12, slats: 5 },
}

/**
 * One persistent mesh per chapter image, shared by every page that shows it.
 *
 * All of them are pre-rendered in the GlobalCanvas children with no tracker (see Canvas.tsx), so textures are
 * uploaded and shaders compiled before any page needs them. A page takes one over by rendering a <UseCanvas> with
 * the same `id` and passing its own `track`. `dispose={false}` keeps the mesh when the last page lets go: it then
 * receives `inactive`.
 */
export function ChapterImageScene({ chapter, ...props }: SharedProps & { chapter: Chapter }) {
  return (
    <UseCanvas id={`chapter:${chapter.path}`} dispose={false} {...props}>
      {({ key, ...shared }: any) => <ChapterImage chapter={chapter} {...shared} />}
    </UseCanvas>
  )
}

const NO_TRACK = { current: null }

/** Everything that decides which pixels of the photo are where on screen */
type Pose = Record<(typeof FIELDS)[number], number>
const FIELDS = ['x', 'y', 'w', 'h', 'progress', 'parallax', 'zoom', 'grade'] as const
const pose = (): Pose => ({ x: 0, y: 0, w: 0, h: 0, progress: 0.5, parallax: 0.1, zoom: 0, grade: 1 })

/**
 * The image is always in one of three states:
 *
 *   slot    follows the element of the current page
 *   held    its page is leaving: the last pose stays, whatever happens to the element, the scroll position or the hover
 *   flying  a new page has a slot for it: every field of the pose goes from the held value to the live value of the
 *           new slot, on one clock
 *
 * Position, crop, parallax offset and colour all come from the pose, so there's no value left that could jump.
 */
function ChapterImage({
  chapter,
  track,
  pinnedTo,
  inactive,
  role = 'thumb',
  hovered = false,
  transitionState,
  transitionData,
}: SharedProps & { chapter: Chapter; inactive?: boolean }) {
  const { requestRender, scaleMultiplier: unit } = useScrollRig()
  const viewport = useWindowSize()
  const invalidate = useThree((s) => s.invalidate)
  const group = useRef<Group>(null!)
  const texture = useAsset<Texture>(large(chapter.image))
  const material = useMemo(() => new ImageMaterial(), [])
  const u = material.uniforms
  useEffect(() => () => material.dispose(), [material])

  const ref = (track && 'current' in track ? track : NO_TRACK) as RefObject<HTMLElement>
  const { position, scale, scrollState, inViewport, update } = useTracker(ref, { rootMargin: '15%' })

  const shown = useRef(pose()).current // on screen now
  const target = useRef(pose()).current // where the slot wants it
  const from = useRef(pose()).current // start of a flight
  const flight = useRef({ state: 'slot' as 'slot' | 'held' | 'flying', t: 1, turn: 0 }).current
  const slot = useRef<HTMLElement | null>(null)
  const fade = useRef({ value: 1 }).current

  useLayoutEffect(() => {
    if (!texture) return
    u.uMap.value = texture
    const image = texture.image as { width: number; height: number }
    u.uImage.value.set(image.width, image.height)
    u.uBend.value = 0.03
    u.uSplit.value = 0.003
    invalidate()
  }, [texture])

  // Page transitions. In a layout effect: no frame can draw between the page change and the change of state.
  // The mesh gets transitionState from whichever page uses it, and can miss some of them, so this compares elements.
  useLayoutEffect(() => {
    const leaving = !!transitionState && transitionState.startsWith('exit')
    if (leaving) {
      if (flight.state === 'held' || slot.current !== ref.current) return
      if (transitionData?.hero === chapter.path && group.current.visible) flight.state = 'held'
      else tween(fade, 'value', 0, { duration: 0.45 })
      return
    }
    if (inactive || !ref.current || ref.current === slot.current) return
    slot.current = ref.current
    fade.value = 1
    if (flight.state === 'held') {
      Object.assign(from, shown)
      flight.state = 'flying'
      flight.t = 0
      tween(flight, 't', 1, { duration: 1.35, ease: easeInOutCubic, onComplete: () => (flight.state = 'slot') })
    } else {
      flight.state = 'slot'
      flight.t = 1
      // a fresh appearance: opens when it comes into view
      u.uReveal.value = 0
      u.uSlats.value = ROLE[role].slats
      Object.assign(shown, { grade: ROLE[role].grade, zoom: 0, parallax: ROLE[role].parallax })
    }
    invalidate()
  })

  // the page scrolled behind the transition, or a new page took the mesh over: measure from the real scroll position
  useLayoutEffect(() => {
    update({ scroll: { x: 0, y: window.scrollY } as any })
    requestRender()
    invalidate()
  }, [transitionState, track, scale, inViewport, hovered])

  // a slot inside a pinned stage: its place on the stage never changes, the stage knows where it is on screen
  const box = useMemo(() => {
    const root = pinnedTo?.root.current
    return root && ref.current ? boxIn(ref.current, root) : null
  }, [pinnedTo, ref.current, scale])

  useFrame((state, delta) => {
    const attached = !inactive && !!slot.current?.isConnected && scale.x > 0

    if (attached && flight.state !== 'held') {
      target.x = box ? box.x * unit : position.x
      target.y = box ? (viewport.height / 2 - pinnedTo!.stage.top - box.top - box.height / 2) * unit : position.y
      target.w = scale.x
      target.h = scale.y
      target.progress = box ? 0.5 + pinnedTo!.stage.p * 0.35 : MathUtils.clamp(scrollState.progress, 0, 1)
      target.parallax = ROLE[role].parallax
      target.zoom = hovered ? 0.06 : 0
      target.grade = hovered ? 0 : ROLE[role].grade

      if (flight.state === 'flying') {
        for (const f of FIELDS) shown[f] = MathUtils.lerp(from[f], target[f], flight.t)
        // the live scroll position, also while Lenis is stopped
        update({ scroll: { x: 0, y: window.scrollY } as any })
      } else {
        // hover eases, the rest is where the slot is
        const { grade, zoom } = shown
        Object.assign(shown, target)
        const dt = Math.min(delta, 1 / 30)
        shown.grade = MathUtils.damp(grade, target.grade, 5, dt)
        shown.zoom = MathUtils.damp(zoom, target.zoom, 5, dt)
        if (Math.abs(shown.grade - target.grade) + Math.abs(shown.zoom - target.zoom) > 0.002) state.invalidate()
      }
    }

    const inView = box ? pinnedTo!.stage.shown > 0 : scrollState.inViewport
    const visible = !!texture && shown.w > 0 && (flight.state !== 'slot' || (attached && inView))
    group.current.visible = visible
    if (!visible) return

    // opens once a tenth of the slot is on screen
    const onScreen = box ? pinnedTo!.stage.shown : scrollState.visibility
    if (flight.state === 'slot' && u.uReveal.value === 0 && onScreen > 0.1 && !isTweening(u.uReveal, 'value')) {
      tween(u.uReveal, 'value', 1, { duration: 1.6, ease: (t) => t })
    }

    // swings a little towards where it's going, flat again when it lands
    const swing = flight.state === 'flying' ? Math.sin(flight.t * Math.PI) : 0
    group.current.rotation.set(swing * 0.12, swing * Math.sign(target.x - from.x || 1) * 0.42, 0)
    group.current.position.set(shown.x, shown.y, swing * 1.5)
    group.current.scale.set(shown.w, shown.h, 1)

    u.uPlane.value.set(shown.w, shown.h)
    u.uProgress.value = shown.progress
    u.uParallax.value = shown.parallax
    u.uZoom.value = shown.zoom
    u.uGrade.value = shown.grade
    u.uVelocity.value = motion.norm
    u.uOpacity.value = fade.value
    if (import.meta.env.DEV)
      debug[chapter.path] = { ...shown, state: flight.state, reveal: u.uReveal.value, fade: fade.value }
    requestRender()
  })

  return (
    <group ref={group} visible={false}>
      <mesh material={material} renderOrder={1}>
        <planeGeometry args={[1, 1, 32, 32]} />
      </mesh>
    </group>
  )
}

// dev only: what every image drew in the last frame, for scripted checks of the transition
const debug: Record<string, object> = {}
if (import.meta.env.DEV) Object.assign(window, { __chapterImages: debug })
