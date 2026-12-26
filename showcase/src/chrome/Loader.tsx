import { useEffect, useMemo, useRef, useState } from 'react'
import { usePreloader, compileScene } from '@14islands/r3f-scroll-rig'

import { invalidate } from '../canvas/invalidate'
import { Word } from '../components/Word'
import { placeClass } from '../components/WordStage'
import { restingWord, type WordMotion } from '../webgl/word/WordScene'
import { tween, easeInOutCubic } from '../canvas/tween'
import { wordTones } from '../canvas/stage'
import { themeOf, wordOf } from '../data/chapters'
import { currentPath } from '../router/router'
import { useUI } from '../hooks/useUI'
import { finishIntro } from '../hooks/intro'
import { reducedMotion } from '../hooks/device'
import { timeline } from './timeline'
import s from './Loader.module.css'

const kb = (bytes = 0) => (bytes / 1024).toFixed(0).padStart(4, ' ') + ' KB'
const name = (url: string | string[]) => String(url).split('/').pop()
const pad = (n: number) => String(Math.round(n)).padStart(3, '0')

const SPEED = 0.8 // at most this much of the word per second, however fast the network
const LAYERS = 170

type Phase = 'print' | 'settle' | 'gone'

/**
 * The first screen prints the first page. usePreloader() reports byte-weighted progress over the critical group of
 * <PreloadAssets>, and that progress is how much of the page's word has been printed, slice by slice.
 *
 * When `ready` turns true the textures are on the GPU. compileScene() then compiles every shader in the scene, hidden
 * meshes included. The word turns to the front, flattens, and is the headline of the page that mounts underneath:
 * the page puts its own copy in exactly this place (placeClass).
 */
export function Loader() {
  const enhanced = useUI((s) => s.enhanced)
  const ready = usePreloader((s) => s.ready)
  const assets = usePreloader((s) => s.assets)
  const [phase, setPhase] = useState<Phase>('print')
  const [compiled, setCompiled] = useState(false)
  const counter = useRef<HTMLSpanElement>(null)
  const layer = useRef<HTMLSpanElement>(null)
  const path = useMemo(currentPath, [])
  const word = wordOf(path)
  const motion = useMemo<WordMotion>(
    () => ({ ...restingWord(), print: 0, spin: reducedMotion ? 0 : -0.95, tilt: reducedMotion ? 0 : 0.42, depth: 1 }),
    []
  )

  // the canvas calls this before each frame it draws
  const step = (m: WordMotion, _: unknown, delta: number) => {
    if (phase !== 'print') return
    const { progress } = usePreloader.getState()
    // hold the last slices until the shaders are compiled
    const goal = compiled ? 1 : Math.min(progress, 0.94)
    const before = m.print
    m.print = Math.min(goal, before + Math.min(delta, 0.05) * SPEED)
    if (!reducedMotion) m.spin = -0.95 + m.print * 0.5
    if (counter.current) counter.current.textContent = pad(m.print * 100)
    if (layer.current) layer.current.textContent = pad(m.print * LAYERS)
    if (m.print !== before) invalidate()
    if (m.print >= 1) window.setTimeout(settle)
  }

  // new bytes, or nothing left to compile: ask for the next frame
  useEffect(() => usePreloader.subscribe(() => invalidate()), [])
  useEffect(() => invalidate(), [compiled])

  useEffect(() => {
    // without the canvas (WebGL off or unsupported) there is nothing to load
    if (!enhanced) return leave()
    // never hold the page back for a stalled request
    const t = window.setTimeout(() => {
      motion.print = 1
      settle()
    }, 12000)
    return () => window.clearTimeout(t)
  }, [enhanced])

  useEffect(() => {
    if (!ready) return
    timeline.ready = performance.now()
    compileScene().then(() => {
      timeline.compiled = performance.now()
      timeline.compileMs = timeline.compiled - timeline.ready
      setCompiled(true)
    })
  }, [ready])

  const settling = useRef(false)
  function settle() {
    if (settling.current) return
    settling.current = true
    timeline.intro = performance.now()
    setPhase('settle')
    const options = { duration: reducedMotion ? 0.01 : 1.15, ease: easeInOutCubic }
    tween(motion, 'spin', 0, options)
    tween(motion, 'tilt', 0, options)
    // flattens at the end of the turn, when there's no side left to see
    tween(motion, 'depth', 0, { ...options, delay: options.duration * 0.45, onComplete: leave })
  }

  function leave() {
    if (!timeline.intro) timeline.intro = performance.now()
    finishIntro()
    // the page's own word is in place by then
    window.setTimeout(() => setPhase('gone'), 500)
  }

  if (phase === 'gone') return null

  const list = Object.values(assets).filter((a) => a.group === 'critical')
  return (
    <div className={s.loader} data-phase={phase} role="status" aria-label="Loading">
      <div className={`${s.inner} grid`}>
        <p className={`${s.counter} t-h1`} aria-hidden>
          <span ref={counter}>000</span>
        </p>
        <p className={`${s.layer} t-label`} aria-hidden>
          <span className="fg-3">Layer</span> <span ref={layer}>000</span>
          <span className="fg-3"> / {LAYERS}</span>
          <br />
          <span className="fg-3">{compiled ? 'compileScene() done' : ready ? 'compileScene()' : 'usePreloader()'}</span>
        </p>
        <ul className={`${s.list} t-label`} aria-hidden>
          {list.map((a) => (
            <li key={String(a.url)} data-status={a.status}>
              <span>{name(a.url)}</span>
              <span>{kb(a.bytesTotal)}</span>
            </li>
          ))}
        </ul>
      </div>
      {enhanced && (
        <Word
          {...word}
          className={placeClass}
          motion={motion}
          tone={wordTones[themeOf(path)]}
          onFrame={step}
          label="usePreloader().progress"
        />
      )}
    </div>
  )
}
