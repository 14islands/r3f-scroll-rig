import { useEffect, useRef, useState, type RefObject } from 'react'
import { UseCanvas, useScrollRig, useScrollbar, useTracker, styles } from '@14islands/r3f-scroll-rig'

import { Page } from '../components/chapter/Page'
import { ChapterHero } from '../components/chapter/ChapterHero'
import { NextChapter } from '../components/chapter/NextChapter'
import { Section } from '../components/chapter/Section'
import { Figure } from '../components/Figure'
import { Segmented } from '../components/demo/Segmented'
import { useScrollTick } from '../components/demo/useScrollTick'
import { Billboard, stickyProgress, turnAt } from '../webgl/Billboard'
import { images, large, small, type ImageId } from '../data/images'
import { isSmall } from '../hooks/device'
import { chapterByPath } from '../data/chapters'
import { motion } from '../canvas/motion'
import { easeInOutExpo } from '../canvas/tween'
import c from '../components/chapter/Chapter.module.css'
import s from './Motion.module.css'

const chapter = chapterByPath('/motion')!

export function MotionPage() {
  return (
    <Page>
      {/* the word leans into the scroll */}
      <ChapterHero chapter={chapter} onFrame={(word) => (word.spin = motion.norm * 0.7)} />
      <InstrumentSection />
      <ScrollToSection />
      <StickySection />
      <MarqueeSection />
      <NextChapter chapter={chapter} />
    </Page>
  )
}

/* 04.1 useScrollbar ---------------------------------------------------------------------------------------------- */

const SAMPLES = 180

function InstrumentSection() {
  const { scroll, enabled, __lenis } = useScrollbar()
  const panel = useRef<HTMLDivElement>(null)
  const { inViewport } = useTracker(panel as RefObject<HTMLElement>)
  const out = useRef<Record<string, HTMLElement | null>>({})
  const set = (k: string) => (el: HTMLElement | null) => void (out.current[k] = el)
  const trace = useRef<SVGPolylineElement>(null)

  useScrollTick(() => {
    const o = out.current
    const y = enabled ? scroll.y : window.scrollY
    const limit = enabled ? scroll.limit : document.documentElement.scrollHeight - innerHeight
    o.y!.textContent = String(Math.round(y)).padStart(5, '0')
    o.limit!.textContent = String(Math.round(limit))
    o.progress!.textContent = ((y / Math.max(1, limit)) * 100).toFixed(1)
    o.dir!.textContent = scroll.direction < 0 ? '↑' : '↓'
  })

  // the trace keeps sampling while the panel is on screen, so it shows Lenis easing out to zero
  useEffect(() => {
    if (!inViewport) return
    const values: number[] = Array(SAMPLES).fill(0)
    let raf = 0
    const tick = () => {
      const v = enabled ? scroll.velocity || 0 : 0
      values.push(v)
      values.shift()
      trace.current?.setAttribute(
        'points',
        values.map((val, i) => `${i},${50 - Math.max(-48, Math.min(48, val * 0.9))}`).join(' ')
      )
      if (out.current.vel) out.current.vel.textContent = (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [inViewport, enabled])

  const lerp = (__lenis as any)?.options?.lerp

  return (
    <Section
      index="04.1"
      title="The scrollbar, measured"
      api={['<SmoothScrollbar>', 'useScrollbar()', 'onScroll']}
      demo={
        <div ref={panel} className={`${s.panel} grid`}>
          <div className={s.big}>
            <p className="t-label fg-3">scroll.y</p>
            <p className={`${s.bigNum} t-h1 t-mono`} ref={set('y')}>
              00000
            </p>
          </div>
          <dl className={`${c.readout} ${s.panelReadout} t-label`}>
            <dt>scroll.limit</dt>
            <dd ref={set('limit')}>0</dd>
            <dt>progress %</dt>
            <dd ref={set('progress')}>0</dd>
            <dt>scroll.direction</dt>
            <dd ref={set('dir')} className="accent">
              ↓
            </dd>
            <dt>scroll.velocity</dt>
            <dd ref={set('vel')}>+0.00</dd>
            <dt>lerp</dt>
            <dd>{lerp ?? (enabled ? '…' : 'native')}</dd>
          </dl>
          <figure className={s.trace} data-proxy="scroll.velocity, sampled each animation frame">
            <svg viewBox={`0 0 ${SAMPLES - 1} 100`} preserveAspectRatio="none">
              <line x1="0" x2={SAMPLES} y1="50" y2="50" className={s.zero} />
              <polyline ref={trace} className={s.line} points="" />
            </svg>
            <figcaption className="t-label fg-3">velocity · last {SAMPLES} frames</figcaption>
          </figure>
        </div>
      }
    >
      <p>
        SmoothScrollbar runs Lenis on the real window scroll: native scrollbars, keyboard, find-in-page and anchor links
        all keep working. The rig steps it from the R3F frameloop, so scroll and meshes update in the same frame.
      </p>
      <p>
        <code>useScrollbar()</code> exposes the values; <code>onScroll</code> subscribes without re-rendering.
      </p>
    </Section>
  )
}

/* 04.2 scrollTo -------------------------------------------------------------------------------------------------- */

const easings = { expo: easeInOutExpo, linear: (t: number) => t } as const

function ScrollToSection() {
  const { enabled } = useScrollbar()
  // the store types scrollTo with one argument, but it forwards every argument to Lenis
  const scrollTo = useScrollbar().scrollTo as (target: number | string, options?: object) => void
  const [ease, setEase] = useState<keyof typeof easings>('expo')
  const go = (target: number | string, label: string) => () => {
    if (enabled)
      scrollTo(target, { duration: 1.8, easing: easings[ease], offset: typeof target === 'string' ? -96 : 0 })
    else if (typeof target === 'number') window.scrollTo({ top: target, behavior: 'smooth' })
    else document.querySelector(target)?.scrollIntoView({ behavior: 'smooth' })
    setLast(label)
  }
  const [last, setLast] = useState('–')
  return (
    <Section
      index="04.2"
      title="Go somewhere"
      api={['scrollTo(target, { duration, easing, offset })']}
      demo={
        <div className={`${c.demo} grid`}>
          <div className={s.scrollTo}>
            <div className={`${c.controls} t-label`}>
              <button className={c.control} onClick={go('#billboard', "scrollTo('#billboard')")}>
                scrollTo('#billboard')
              </button>
              <button className={c.control} onClick={go('#marquee', "scrollTo('#marquee')")}>
                scrollTo('#marquee')
              </button>
              <button className={c.control} onClick={go(0, 'scrollTo(0)')}>
                scrollTo(0)
              </button>
            </div>
            <Segmented
              label="easing"
              options={['expo', 'linear'] as const}
              value={ease}
              onChange={setEase}
              format={(e) => `easing: ${e}`}
            />
            <p className="t-label fg-3">
              last call <span className="accent">{last}</span>
            </p>
          </div>
        </div>
      }
    >
      <p>
        Targets can be a number, a selector or an element. While Lenis animates there, every scene on the way receives
        the velocity, so the images bend in flight.
      </p>
    </Section>
  )
}

/* 04.3 StickyScrollScene ----------------------------------------------------------------------------------------- */

const sequence: ImageId[] = ['arch-lines', 'seashore-gray', 'concrete-shadows']

function StickySection() {
  const area = useRef<HTMLDivElement>(null)
  const sticky = useRef<HTMLDivElement>(null)
  const imgs = [useRef<HTMLImageElement>(null), useRef<HTMLImageElement>(null), useRef<HTMLImageElement>(null)]
  const { hasSmoothScrollbar } = useScrollRig()
  const { scrollState, rect } = useTracker(area as RefObject<HTMLElement>)
  const out = useRef<HTMLSpanElement>(null)
  const count = useRef<HTMLSpanElement>(null)
  const bar = useRef<HTMLSpanElement>(null)

  useScrollTick(() => {
    const t = stickyProgress(scrollState.viewport, rect.height, window.innerHeight)
    if (out.current) out.current.textContent = t.toFixed(3)
    if (bar.current) bar.current.style.setProperty('--v', String(t))
    if (count.current) count.current.textContent = String(Math.round(turnAt(t)) + 1)
  })

  return (
    <Section
      id="billboard"
      index="04.3"
      title="Pinned while the page scrolls"
      api={['<StickyScrollScene>', 'position: sticky', 'powerups']}
      demo={
        <div ref={area} className={s.stickyArea}>
          <div ref={sticky} className={s.sticky} data-proxy="position: sticky · StickyScrollScene">
            {sequence.map((id, i) => (
              <img
                key={id}
                ref={imgs[i]}
                className={`${s.seqImg} ${styles.hiddenWhenSmooth}`}
                src={isSmall ? small(id) : large(id)}
                alt={images[id].alt}
                crossOrigin="anonymous"
              />
            ))}
            <div className={`${s.stickyHud} t-label`}>
              <span>
                <span ref={count}>1</span>
                <span className="fg-3"> / 03</span>
              </span>
              <span className={s.stickyMeter}>
                <span ref={bar} className={c.meter} />
              </span>
              <span>
                sticky progress{' '}
                <span ref={out} className="accent">
                  0.000
                </span>
              </span>
            </div>
          </div>
          {hasSmoothScrollbar && (
            <UseCanvas>
              <Billboard track={sticky as RefObject<HTMLElement>} imgs={imgs as RefObject<HTMLImageElement>[]} />
            </UseCanvas>
          )}
        </div>
      }
    >
      <p>
        A <code>position: sticky</code> element inside a tall area. StickyScrollScene tracks the area and holds the mesh
        where the element sticks. Its children get the scroll state of the whole area. Here that turns a billboard with
        a photo on each side of its prisms, in one draw call.
      </p>
    </Section>
  )
}

/* 04.4 Velocity -------------------------------------------------------------------------------------------------- */

const strip: ImageId[] = ['concrete-diagonal', 'pine-dark', 'seashore-gray', 'oslo-white', 'water-mountains']

function MarqueeSection() {
  const { scroll, enabled } = useScrollbar()
  const row = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const { inViewport } = useTracker(row as RefObject<HTMLElement>)

  useEffect(() => {
    if (!inViewport) return
    let x = 0
    let skew = 0
    let raf = 0
    const tick = () => {
      const v = enabled ? scroll.velocity || 0 : 0
      x -= 0.6 + Math.abs(v) * 0.5
      skew += (Math.max(-14, Math.min(14, -v * 0.5)) - skew) * 0.12
      const w = track.current!.scrollWidth / 2
      if (-x > w) x += w
      track.current!.style.transform = `translate3d(${x}px, 0, 0) skewX(${skew.toFixed(2)}deg)`
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [inViewport, enabled])

  const text = 'Velocity · Direction · Progress · '
  return (
    <Section
      id="marquee"
      index="04.4"
      title="Speed as material"
      api={['scroll.velocity']}
      demo={
        <>
          <div ref={row} className={s.marquee} aria-hidden>
            <div ref={track} className={`${s.marqueeTrack} t-display`}>
              <span>{text.repeat(3)}</span>
              <span>{text.repeat(3)}</span>
            </div>
          </div>
          <div className={`${s.strip} grid`}>
            {strip.map((id, i) => (
              <Figure
                key={id}
                image={id}
                ratio={3 / 4}
                bend={0.22}
                split={0.016}
                parallax={0.06}
                revealMode={i % 2 ? 'dissolve' : 'blinds'}
                className={s.stripItem}
                sizes="(max-width: 800px) 50vw, 20vw"
                label={`bend 0.22`}
              />
            ))}
          </div>
        </>
      }
    >
      <p>
        The marquee is DOM: its speed and skew follow the velocity. The images below bend as one sheet, because the
        shader offsets them in clip space with the same curve across the screen. Scroll fast.
      </p>
    </Section>
  )
}
