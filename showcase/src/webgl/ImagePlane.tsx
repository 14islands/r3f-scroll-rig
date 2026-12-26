import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { MathUtils, type Mesh, type Texture } from 'three'
import type { ScrollState } from '@14islands/r3f-scroll-rig'

import { invalidate } from '../canvas/invalidate'
import { ImageMaterial } from './ImageMaterial'
import { motion } from '../canvas/motion'
import { stage } from '../canvas/stage'
import { tween, isTweening, easeOutCubic } from '../canvas/tween'

export type ImageSettings = {
  parallax?: number // inner parallax, fraction of the image height
  zoom?: number
  bend?: number // clip space bend from scroll velocity
  split?: number // chromatic split from scroll velocity
  grade?: number // 0 color, 1 two-color print
  ripple?: number // pointer ripple + lens on hover
  revealMode?: 'blinds' | 'dissolve'
  slats?: number
  // 'enter': animate in when the tracker first reports inViewport
  // 'scroll': bind the reveal to scrollState.visibility
  revealOn?: 'enter' | 'scroll' | 'none'
  revealDelay?: number
  revealDuration?: number
  opacity?: number
  replay?: number // change it to play the reveal again
  // per-frame hook for page specific bindings (labels, custom uniforms)
  onFrame?: (material: ImageMaterial, scrollState: ScrollState, delta: number) => void
}

export type ImagePlaneProps = ImageSettings & {
  texture: Texture
  scale: ArrayLike<number>
  scrollState: ScrollState
  inViewport: boolean
}

/**
 * A textured plane that fills the `scale` a ScrollScene passes down, with all the scroll-driven uniforms wired.
 * The ScrollScene moves the parent group; this only animates the material.
 */
export function ImagePlane({
  texture,
  scale,
  scrollState,
  inViewport,
  parallax = 0.1,
  zoom = 0,
  bend = 0.035,
  split = 0.004,
  grade = 0,
  ripple = 0,
  revealMode = 'blinds',
  slats = 6,
  revealOn = 'enter',
  revealDelay = 0.1,
  revealDuration = 1.8,
  opacity = 1,
  replay = 0,
  onFrame,
}: ImagePlaneProps) {
  const mesh = useRef<Mesh>(null!)
  const material = useMemo(() => new ImageMaterial(), [])
  const u = material.uniforms
  const hover = useRef({ target: 0 }).current
  useEffect(() => () => material.dispose(), [material])

  useLayoutEffect(() => {
    u.uMap.value = texture
    const image = texture.image as { width: number; height: number }
    u.uImage.value.set(image.width, image.height)
    invalidate()
  }, [texture])

  useLayoutEffect(() => {
    u.uParallax.value = parallax
    u.uZoom.value = zoom
    u.uBend.value = bend
    u.uSplit.value = split
    u.uGrade.value = grade
    u.uRipple.value = ripple
    u.uRevealMode.value = revealMode === 'dissolve' ? 1 : 0
    u.uSlats.value = slats
    if (revealOn === 'none') u.uReveal.value = 1
    // a uniform is no React Three Fiber prop: nobody else knows that the picture changed
    invalidate()
  }, [parallax, zoom, bend, split, grade, ripple, revealMode, slats, revealOn])

  useEffect(() => {
    if (!replay) return
    u.uReveal.value = 0
    tween(u.uReveal, 'value', 1, { duration: revealDuration, delay: 0.1, ease: (t) => t })
  }, [replay])

  useFrame((state, delta) => {
    u.uPlane.value.set(scale[0], scale[1])
    u.uProgress.value = scrollState.progress
    u.uVelocity.value = motion.norm
    u.uOpacity.value = opacity * stage.pageOpacity
    if (revealOn === 'scroll') u.uReveal.value = easeOutCubic(MathUtils.clamp(scrollState.visibility * 1.1, 0, 1))
    // 'enter': reveal once, when a tenth of the element is on screen (inViewport has a margin, it fires too early)
    if (revealOn === 'enter' && inViewport && u.uReveal.value === 0 && scrollState.visibility > 0.1) {
      if (!isTweening(u.uReveal, 'value'))
        tween(u.uReveal, 'value', 1, { duration: revealDuration, delay: revealDelay, ease: (t) => t })
    }
    // hover: ease towards the target and keep frames coming while it moves (frameloop="demand")
    const h = u.uHover.value
    u.uHover.value = MathUtils.damp(h, hover.target, 5, Math.min(delta, 1 / 30))
    if (Math.abs(u.uHover.value - hover.target) > 0.002 || hover.target > 0) {
      u.uTime.value += Math.min(delta, 1 / 30)
      state.invalidate()
    }
    onFrame?.(material, scrollState, delta)
  })

  const pointer = ripple
    ? {
        onPointerMove: (e: ThreeEvent<PointerEvent>) => {
          if (e.uv) u.uMouse.value.copy(e.uv)
          invalidate()
        },
        onPointerOver: () => {
          hover.target = 1
          invalidate()
        },
        onPointerOut: () => {
          hover.target = 0
          invalidate()
        },
      }
    : {}

  return (
    <mesh ref={mesh} scale={[scale[0], scale[1], 1]} material={material} {...pointer}>
      <planeGeometry args={[1, 1, 32, 32]} />
    </mesh>
  )
}
