// Minimal tweening for uniforms and other numbers, driven by the R3F frameloop.
//
// With frameloop="demand" nothing renders unless something asks for a frame, so an animation has to keep
// requesting frames until it's done. <TweenTicker> runs every active tween once per frame and calls
// invalidate() while any are left.
import { useFrame } from '@react-three/fiber'
import { invalidate } from './invalidate'

export const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t))
export const easeInOutExpo = (t: number) =>
  t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2
export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3)

type Options = {
  duration?: number
  delay?: number
  ease?: (t: number) => number
  onUpdate?: () => void
  onComplete?: () => void
}
type Tween = Required<Options> & { target: any; key: string; from: number; to: number; start: number }

const active = new Set<Tween>()
const now = () => performance.now() / 1000

export function tween(target: any, key: string, to: number, options: Options = {}) {
  for (const t of active) if (t.target === target && t.key === key) active.delete(t)
  active.add({
    target,
    key,
    from: target[key],
    to,
    start: now(),
    duration: options.duration ?? 1,
    delay: options.delay ?? 0,
    ease: options.ease ?? easeOutExpo,
    onUpdate: options.onUpdate ?? (() => {}),
    onComplete: options.onComplete ?? (() => {}),
  })
  // may be called outside of the canvas: kick the frameloop
  invalidate()
}

export function isTweening(target: any, key?: string) {
  for (const t of active) if (t.target === target && (key === undefined || t.key === key)) return true
  return false
}

export function TweenTicker() {
  // priority -10: values are ready before the scenes read them
  useFrame((state) => {
    if (!active.size) return
    const time = now()
    for (const t of active) {
      const p = (time - t.start - t.delay) / t.duration
      if (p < 0) continue
      if (p >= 1) {
        t.target[t.key] = t.to
        active.delete(t)
        t.onUpdate()
        t.onComplete()
      } else {
        t.target[t.key] = t.from + (t.to - t.from) * t.ease(p)
        t.onUpdate()
      }
    }
    if (active.size) state.invalidate()
  }, -10)
  return null
}
