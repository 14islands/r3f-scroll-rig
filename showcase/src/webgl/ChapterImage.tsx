import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { UseCanvas, useAsset, useScrollRig, useTracker } from '@14islands/r3f-scroll-rig'
import { MathUtils, type Group, type Mesh, type Texture } from 'three'

import { ImageMaterial } from './ImageMaterial'
import { large } from '../data/images'
import type { Chapter } from '../data/chapters'
import { motion } from '../canvas/motion'
import { tween, isTweening, easeInOutExpo } from '../canvas/tween'

export type ChapterRole = 'thumb' | 'hero' | 'next'

type SharedProps = {
  track?: RefObject<HTMLElement | null> | Record<string, never>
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

function ChapterImage({
  chapter,
  track,
  inactive,
  role = 'thumb',
  hovered = false,
  transitionState,
  transitionData,
}: SharedProps & { chapter: Chapter; inactive?: boolean }) {
  const { requestRender } = useScrollRig()
  const invalidate = useThree((s) => s.invalidate)
  const group = useRef<Group>(null!)
  const mesh = useRef<Mesh>(null!)
  const texture = useAsset<Texture>(large(chapter.image))
  const material = useMemo(() => new ImageMaterial(), [])
  const u = material.uniforms
  useEffect(() => () => material.dispose(), [material])

  const ref = (track && 'current' in track ? track : NO_TRACK) as RefObject<HTMLElement>
  const { position, scale, scrollState, inViewport, update } = useTracker(ref, { rootMargin: '15%' })

  // where the mesh is drawn now, in world units relative to the center of the screen
  const cur = useRef({ x: 0, y: 0, w: 0, h: 0 }).current
  // a flight from the previous page's element to this page's element
  const flight = useRef({ t: 1, from: { x: 0, y: 0, w: 0, h: 0 }, carrying: false }).current
  const fade = useRef({ value: 1 }).current
  const isHero = transitionData?.hero === chapter.path

  useLayoutEffect(() => {
    if (!texture) return
    u.uMap.value = texture
    const image = texture.image as { width: number; height: number }
    u.uImage.value.set(image.width, image.height)
    u.uBend.value = 0.03
    u.uSplit.value = 0.003
  }, [texture])

  // role settings ease in, so a carried image changes its look during the flight
  useEffect(() => {
    const r = ROLE[role]
    tween(u.uParallax, 'value', r.parallax, { duration: 1.4 })
    u.uSlats.value = r.slats
  }, [role])

  // hover from the DOM row, tunneled through UseCanvas
  useEffect(() => {
    const grade = hovered ? 0 : ROLE[role].grade
    tween(u.uGrade, 'value', grade, { duration: hovered ? 0.9 : 1.4 })
    tween(u.uZoom, 'value', hovered ? 0.06 : 0, { duration: 1.2 })
  }, [hovered, role])

  // the page scrolled behind the transition, or a new page took the mesh over: measure from the real scroll position
  useLayoutEffect(() => {
    update({ scroll: { x: 0, y: window.scrollY } as any })
    requestRender()
    invalidate()
  }, [transitionState, track, scale])

  // frameloop="demand": the IntersectionObserver can report after the scrollbar stopped asking for frames
  useLayoutEffect(() => invalidate(), [inViewport])

  // page transitions
  // The mesh outlives its pages and gets transitionState from whichever page uses it, through UseCanvas. It can
  // skip states (a page that mounts during 'enter' may hand it 'entering' first), so act on the change of phase.
  const phase = useRef<'in' | 'out'>('in')
  useEffect(() => {
    const out = transitionState === 'exit' || transitionState === 'exiting'
    if (out && phase.current === 'in') {
      phase.current = 'out'
      if (isHero) {
        // carried to the next page: stays on screen while the page under it changes
        flight.carrying = true
      } else {
        tween(fade, 'value', 0, { duration: 0.45 })
      }
    }
    if (!out && (phase.current === 'out' || transitionState === 'enter' || transitionState === 'appear')) {
      phase.current = 'in'
      if (flight.carrying && cur.w > 0) {
        // fly from where it was drawn on the previous page to its slot on this page
        flight.carrying = false
        flight.from = { ...cur }
        flight.t = 0
        tween(flight, 't', 1, { duration: 1.5, delay: 0.05, ease: easeInOutExpo })
        u.uReveal.value = 1
      } else {
        // a fresh appearance: the reveal plays when it comes into view
        u.uReveal.value = 0
      }
      fade.value = 1
    }
  }, [transitionState])

  const leaving = transitionState === 'exit' || transitionState === 'exiting'

  useFrame(() => {
    if (!group.current) return
    const attached = !inactive && !!ref.current?.isConnected && scale.x > 0
    const flying = flight.t < 1

    // the target can move under a flight (scroll restored, fonts loaded): keep measuring
    if (flying) update({ scroll: { x: 0, y: window.scrollY } as any })

    // the reveal plays once a tenth of the slot is on screen
    if (attached && !flying && !leaving && u.uReveal.value === 0 && scrollState.visibility > 0.1) {
      if (!isTweening(u.uReveal, 'value')) tween(u.uReveal, 'value', 1, { duration: 1.6, ease: (t) => t })
    }

    if (attached) {
      if (flying) {
        const k = flight.t
        cur.x = MathUtils.lerp(flight.from.x, position.x, k)
        cur.y = MathUtils.lerp(flight.from.y, position.y, k)
        cur.w = MathUtils.lerp(flight.from.w, scale.x, k)
        cur.h = MathUtils.lerp(flight.from.h, scale.y, k)
      } else {
        cur.x = position.x
        cur.y = position.y
        cur.w = scale.x
        cur.h = scale.y
      }
    }

    // visible while tracked and in view, while flying, or while carried between two pages
    const visible = !!texture && cur.w > 0 && ((attached && scrollState.inViewport) || flying || flight.carrying)
    group.current.visible = visible
    if (!visible) return

    group.current.position.set(cur.x, cur.y, 0)
    // a carried image draws over the page it lands on
    mesh.current.renderOrder = flying || flight.carrying ? 10 : 1
    group.current.scale.set(cur.w, cur.h, 1)
    u.uPlane.value.set(cur.w, cur.h)
    u.uProgress.value = attached ? scrollState.progress : 0.5
    u.uVelocity.value = motion.norm
    u.uOpacity.value = fade.value
    requestRender()
  })

  return (
    <group ref={group} visible={false}>
      <mesh ref={mesh} material={material}>
        <planeGeometry args={[1, 1, 32, 32]} />
      </mesh>
    </group>
  )
}
