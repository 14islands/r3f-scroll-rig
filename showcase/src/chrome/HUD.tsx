import { useEffect, useRef } from 'react'
import { useScrollbar } from '@14islands/r3f-scroll-rig'

import { frames, onFrame, useStats } from '../canvas/stage'
import { useUI } from '../hooks/useUI'
import s from './HUD.module.css'

const pad = (n: number, len: number) => String(Math.max(0, Math.round(n))).padStart(len, '0')
const signed = (n: number) => (n >= 0 ? '+' : '−') + Math.abs(n).toFixed(1).padStart(4, '0')
const compact = (n: number) => (n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n))

/**
 * Instrument strip. Reads the rig, never drives it: frames come from the canvas (after each frame it draws), scroll
 * from useScrollbar().onScroll. Values are written to the DOM directly, so the HUD costs no React renders per frame.
 * With frameloop="demand" the frame counter stops when nothing moves.
 */
export function HUD() {
  const { onScroll, enabled } = useScrollbar()
  const enhanced = useUI((s) => s.enhanced)
  const introDone = useUI((s) => s.introDone)
  const stats = useStats()

  const frame = useRef<HTMLSpanElement>(null)
  const led = useRef<HTMLSpanElement>(null)
  const y = useRef<HTMLSpanElement>(null)
  const limit = useRef<HTMLSpanElement>(null)
  const bar = useRef<HTMLSpanElement>(null)
  const vel = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    let off = 0
    return onFrame(() => {
      frame.current!.textContent = pad(frames.count, 6)
      led.current!.dataset.on = 'true'
      window.clearTimeout(off)
      off = window.setTimeout(() => led.current && (led.current.dataset.on = 'false'), 140)
    })
  }, [])

  useEffect(() => {
    const write = (scroll: number, max: number, velocity: number) => {
      y.current!.textContent = pad(scroll, 5)
      limit.current!.textContent = pad(max, 5)
      bar.current!.style.transform = `scaleX(${max > 0 ? scroll / max : 0})`
      vel.current!.textContent = signed(velocity)
    }
    if (enabled) return onScroll(({ scroll, limit, velocity }) => write(scroll, limit, velocity))
    // native scrolling: no velocity
    const onNative = () => write(window.scrollY, document.documentElement.scrollHeight - window.innerHeight, 0)
    onNative()
    window.addEventListener('scroll', onNative, { passive: true })
    return () => window.removeEventListener('scroll', onNative)
  }, [enabled, onScroll])

  return (
    <aside className={`${s.hud} grid t-label`} data-hidden={!introDone} aria-hidden>
      <div className={s.frames}>
        <span className={s.led} ref={led} data-on="false" />
        <span className="fg-3">{enhanced ? 'Frame' : 'WebGL off'}</span>
        <span ref={frame}>000000</span>
        <span className="fg-3">demand</span>
      </div>
      <div className={s.scroll}>
        <span className="fg-3">{enabled ? 'Lenis' : 'Native'}</span>
        <span>
          <span ref={y}>00000</span>
          <span className="fg-3"> / </span>
          <span ref={limit}>00000</span>
        </span>
        <span className={s.track}>
          <span className={s.bar} ref={bar} />
        </span>
        <span className="fg-3">Vel</span>
        <span ref={vel}>+00.0</span>
      </div>
      <div className={s.stats}>
        <span>
          <span className="fg-3">Calls </span>
          {enhanced ? stats.calls : '–'}
        </span>
        <span>
          <span className="fg-3">Tris </span>
          {enhanced ? compact(stats.triangles) : '–'}
        </span>
        <span>
          <span className="fg-3">Prog </span>
          {enhanced ? stats.programs : '–'}
        </span>
        <span>
          <span className="fg-3">Tex </span>
          {enhanced ? stats.textures : '–'}
        </span>
      </div>
    </aside>
  )
}
