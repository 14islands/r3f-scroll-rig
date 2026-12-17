// Scroll motion shared by every shader: one smoothed velocity per frame instead of each mesh reading Lenis.
import { useFrame } from '@react-three/fiber'
import { useScrollbar } from '@14islands/r3f-scroll-rig'
import { MathUtils } from 'three'

export const motion = {
  velocity: 0, // Lenis velocity, px per frame
  smooth: 0, // damped velocity
  norm: 0, // damped velocity mapped to -1..1
  direction: 0,
  frame: 0, // rendered frames since load
}

export function MotionTicker() {
  const { scroll } = useScrollbar()
  useFrame((state, delta) => {
    // after an idle period delta can be seconds long: don't let damping jump
    const dt = Math.min(delta, 1 / 30)
    motion.velocity = scroll.velocity || 0
    motion.direction = scroll.direction
    motion.smooth = MathUtils.damp(motion.smooth, motion.velocity, 7, dt)
    if (Math.abs(motion.smooth) < 0.01 && motion.velocity === 0) motion.smooth = 0
    motion.norm = MathUtils.clamp(motion.smooth / 55, -1, 1)
    motion.frame++
    // the scrollbar stops requesting frames when Lenis settles, the damped value needs a few more
    if (motion.smooth !== 0) state.invalidate()
  }, -9)
  return null
}
