import { useEffect, useRef, useState } from 'react'
import { usePreloader, compileScene, type PreloaderState } from '@14islands/r3f-scroll-rig'

import { useUI } from '../hooks/useUI'
import { finishIntro } from '../hooks/intro'
import { timeline } from './timeline'
import s from './Loader.module.css'

const kb = (bytes = 0) => (bytes / 1024).toFixed(0).padStart(4, ' ') + ' KB'
const name = (url: string | string[]) => String(url).split('/').pop()

/**
 * The first screen. Reads usePreloader(): byte-weighted progress over the critical group of <PreloadAssets>, and
 * every asset's state. When `ready` turns true, the textures are already on the GPU; compileScene() then compiles
 * every shader in the scene, hidden meshes included, before the loader leaves. The first page waits for it (intro.ts).
 */
export function Loader() {
  const enhanced = useUI((s) => s.enhanced)
  const ready = usePreloader((s) => s.ready)
  const progress = usePreloader((s) => s.progress)
  const assets = usePreloader((s) => s.assets)
  const [phase, setPhase] = useState<'loading' | 'compiling' | 'leaving' | 'gone'>('loading')
  const shown = useRef(0)
  const counter = useRef<HTMLSpanElement>(null)

  // the counter eases toward the real progress instead of jumping
  useEffect(() => {
    let raf = 0
    const tick = () => {
      shown.current += (progress - shown.current) * 0.12
      if (Math.abs(progress - shown.current) < 0.001) shown.current = progress
      if (counter.current) counter.current.textContent = String(Math.round(shown.current * 100)).padStart(3, '0')
      if (shown.current !== progress) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [progress])

  useEffect(() => {
    if (phase !== 'loading') return
    // without the canvas (WebGL off or unsupported) there is nothing to load
    if (!enhanced) return leave()
    if (!ready) {
      // never block the page on a stalled request
      const t = window.setTimeout(leave, 12000)
      return () => window.clearTimeout(t)
    }
    setPhase('compiling')
    timeline.ready = performance.now()
    compileScene().then(() => {
      timeline.compiled = performance.now()
      timeline.compileMs = timeline.compiled - timeline.ready
      window.setTimeout(leave, 450)
    })
  }, [ready, enhanced, phase])

  function leave() {
    timeline.intro = performance.now()
    setPhase('leaving')
    finishIntro()
    window.setTimeout(() => setPhase('gone'), 1400)
  }

  if (phase === 'gone') return null

  const list = Object.values(assets).filter((a) => a.group === 'critical')
  return (
    <div className={s.loader} data-phase={phase} aria-live="polite">
      <div className={`${s.inner} grid`}>
        <p className={`${s.kicker} t-label`}>
          <span className="fg-3">PreloadAssets · critical group</span>
          <br />
          {phase === 'compiling' ? 'compileScene()' : ready ? 'ready' : 'usePreloader().progress'}
        </p>
        <ul className={`${s.list} t-label`}>
          {list.map((a) => (
            <li key={String(a.url)} data-status={a.status}>
              <span>{name(a.url)}</span>
              <span className="fg-3">{kb(a.bytesTotal)}</span>
              <span className={s.status}>{a.status}</span>
            </li>
          ))}
        </ul>
        <p className={`${s.counter} t-display`}>
          <span ref={counter}>000</span>
        </p>
        <span className={s.bar} style={{ transform: `scaleX(${progress})` }} />
      </div>
    </div>
  )
}

export type { PreloaderState }
