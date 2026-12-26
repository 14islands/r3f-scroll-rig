import { useRef, useState, type RefObject } from 'react'
import { useScrollRig, useTracker } from '@14islands/r3f-scroll-rig'

import { Page } from '../components/chapter/Page'
import { ChapterHero } from '../components/chapter/ChapterHero'
import { NextChapter } from '../components/chapter/NextChapter'
import { Section } from '../components/chapter/Section'
import { Figure } from '../components/Figure'
import { Segmented, Switch } from '../components/demo/Segmented'
import { useScrollTick } from '../components/demo/useScrollTick'
import { Windows } from './tracking/Windows'
import { chapterByPath } from '../data/chapters'
import { useUI } from '../hooks/useUI'
import c from '../components/chapter/Chapter.module.css'
import s from './Tracking.module.css'

const chapter = chapterByPath('/tracking')!
const f3 = (n: number) => (n < 0 ? '−' : ' ') + Math.abs(n).toFixed(3)

export function TrackingPage() {
  return (
    <Page>
      <ChapterHero chapter={chapter} />
      <Windows />
      <ScrollSceneSection />
      <ProxySection />
      <MarginSection />
      <DomTrackerSection />
      <NextChapter chapter={chapter} />
    </Page>
  )
}

/* 01.1 ScrollScene + scrollState --------------------------------------------------------------------------------- */

function ScrollSceneSection() {
  const frame = useRef<HTMLDivElement>(null)
  return (
    <Section
      index="01.1"
      title="A mesh in place of an element"
      api={['<ScrollScene track={ref}>', 'scrollState']}
      demo={
        <div className={`${c.demo} grid`}>
          <Figure
            image="concrete-shadows"
            frameRef={frame}
            className={s.tall}
            sizes="(max-width: 800px) 100vw, 42vw"
            label="ScrollScene track={ref}"
            parallax={0.18}
            caption={<span>concrete-shadows · 1199 × 1600</span>}
          />
          <div className={s.stickyCol}>
            <ScrollStateReadout target={frame} />
          </div>
        </div>
      }
    >
      <p>
        ScrollScene measures its element once, then moves a group with the scrollbar. Children receive the element's
        size in world units and a <code>scrollState</code> object that changes every frame without a React render.
      </p>
      <p>The readout runs the same tracker from the DOM side, so the numbers match what the shader gets.</p>
    </Section>
  )
}

function ScrollStateReadout({ target }: { target: RefObject<HTMLElement | null> }) {
  const { scrollState, position, bounds, inViewport, scale } = useTracker(target as RefObject<HTMLElement>)
  const { scaleMultiplier } = useScrollRig()
  const out = useRef<Record<string, HTMLElement | null>>({})
  const set = (key: string) => (el: HTMLElement | null) => void (out.current[key] = el)

  useScrollTick(() => {
    const o = out.current
    const meter = (k: string, v: number) => {
      o[k]!.textContent = f3(v)
      o[k + 'Bar']!.style.setProperty('--v', String(Math.min(1, Math.max(0, v))))
    }
    meter('progress', scrollState.progress)
    meter('visibility', scrollState.visibility)
    meter('viewport', scrollState.viewport)
    o.y!.textContent = f3(position.y)
    o.top!.textContent = Math.round(bounds.top) + ' px'
  })

  return (
    <div className={s.readout}>
      <p className={`${s.readoutHead} t-label`}>
        <span className={s.led} data-on={inViewport} />
        scrollState
      </p>
      <dl className={`${c.readout} t-label`}>
        <dt>inViewport</dt>
        <dd className={inViewport ? 'accent' : undefined}>{String(inViewport)}</dd>
        {(['progress', 'visibility', 'viewport'] as const).map((k) => (
          <Row key={k} k={k} set={set} />
        ))}
        <dt>bounds.top</dt>
        <dd ref={set('top')}>0 px</dd>
        <dt>position.y</dt>
        <dd ref={set('y')}>0</dd>
        <dt>scale</dt>
        <dd>
          {scale[0].toFixed(2)} × {scale[1].toFixed(2)}
        </dd>
        <dt>scaleMultiplier</dt>
        <dd>{scaleMultiplier}</dd>
      </dl>
      <p className="t-small">
        <code>progress</code> runs from the element's top entering the viewport to its bottom leaving it.{' '}
        <code>visibility</code> reaches 1 when all of it is in view.
      </p>
    </div>
  )
}

function Row({ k, set }: { k: string; set: (key: string) => (el: HTMLElement | null) => void }) {
  return (
    <>
      <dt>{k}</dt>
      <dd>
        <span ref={set(k)}>0.000</span>
        <span ref={set(k + 'Bar')} className={c.meter} />
      </dd>
    </>
  )
}

/* 01.2 Proxies & debug ------------------------------------------------------------------------------------------- */

function ProxySection() {
  const proxies = useUI((s) => s.proxies)
  const [debug, setDebug] = useState(false)
  return (
    <Section
      index="01.2"
      title="The DOM keeps the layout"
      api={['styles.hiddenWhenSmooth', 'debug']}
      demo={
        <>
          <div className={`${s.toolbar} grid`}>
            <div className={s.toolbarControls}>
              <Switch label="proxies" on={proxies} onChange={(on) => useUI.setState({ proxies: on })} />
              <Switch label="debug" on={debug} onChange={setDebug} />
            </div>
          </div>
          <div className={`${s.trio} grid`}>
            <Figure image="pine-dark" ratio={1} debug={debug} label="1 : 1" className={s.t1} sizes="30vw" />
            <Figure image="concrete-geometric" debug={debug} label="2 : 3" className={s.t2} sizes="25vw" />
            <Figure image="island-fog" ratio={16 / 9} debug={debug} label="16 : 9" className={s.t3} sizes="40vw" />
          </div>
        </>
      }
    >
      <p>
        Each image is an ordinary <code>&lt;img&gt;</code> in a sized frame. With the canvas running, the class{' '}
        <code>styles.hiddenWhenSmooth</code> hides it and a mesh takes its place. CSS still decides every size.
      </p>
      <p>
        Turn on the proxies to see the frames. <code>debug</code> makes ScrollScene draw its debug plane over the mesh.
      </p>
    </Section>
  )
}

/* 01.3 inViewportMargin ------------------------------------------------------------------------------------------ */

const margins = ['0%', '25%', '50%'] as const

function MarginSection() {
  const [margin, setMargin] = useState<(typeof margins)[number]>('25%')
  const frame = useRef<HTMLDivElement>(null)
  const { inViewport } = useTracker(frame as RefObject<HTMLElement>, { rootMargin: margin })
  return (
    <Section
      index="01.3"
      title="Start before it shows"
      api={['inViewportMargin', 'hideOffscreen']}
      demo={
        <div className={`${c.demo} grid`}>
          <div className={s.marginControls}>
            <Segmented
              label="inViewportMargin"
              options={margins}
              value={margin}
              onChange={setMargin}
              format={(m) => `inViewportMargin="${m}"`}
            />
            <p className={`${s.status} t-label`}>
              <span className={s.led} data-on={inViewport} />
              inViewport <span className={inViewport ? 'accent' : 'fg-3'}>{String(inViewport)}</span>
            </p>
          </div>
          <div className={s.marginStage} style={{ ['--m' as string]: parseFloat(margin) }}>
            <span className={s.marginBox} aria-hidden>
              <span className="t-label">rootMargin {margin}</span>
            </span>
            <Figure
              image="water-mountains"
              ratio={3 / 2}
              frameRef={frame}
              inViewportMargin={margin}
              revealMode="dissolve"
              sizes="50vw"
              label={`inViewportMargin="${margin}"`}
            />
          </div>
        </div>
      }
    >
      <p>
        The tracker reports <code>inViewport</code> through an IntersectionObserver. A margin grows the viewport by a
        share of its height, so a scene is mounted and moving before its element scrolls into view.
      </p>
      <p>
        <code>hideOffscreen</code> (on by default) hides the mesh outside that range. Watch draw calls in the bottom bar
        drop as images leave.
      </p>
    </Section>
  )
}

/* 01.4 useTracker without a scene -------------------------------------------------------------------------------- */

const words = ['Measure', 'once.', 'Move', 'with the', 'scrollbar.']

function DomTrackerSection() {
  const block = useRef<HTMLDivElement>(null)
  const { scrollState } = useTracker(block as RefObject<HTMLElement>)
  const readout = useRef<HTMLSpanElement>(null)

  useScrollTick(() => {
    const p = Math.min(1, Math.max(0, scrollState.progress))
    block.current?.style.setProperty('--p', p.toFixed(4))
    if (readout.current) readout.current.textContent = p.toFixed(3)
  })

  return (
    <Section
      index="01.4"
      title="No canvas required"
      api={['useTracker(ref)', 'update()']}
      demo={
        <div ref={block} className={`${s.words} grid`} data-proxy="useTracker(ref) · DOM only" data-guide="always">
          <p className={`${s.wordsLabel} t-label`}>
            progress{' '}
            <span ref={readout} className="accent">
              0.000
            </span>
          </p>
          {words.map((w, i) => (
            <span key={w} className={`${s.word} t-h1`} style={{ ['--k' as string]: i % 2 ? -1 : 1 }}>
              {w}
            </span>
          ))}
        </div>
      }
    >
      <p>
        useTracker is the measuring half of ScrollScene and works on its own. Here it drives a CSS variable: no WebGL,
        no layout reads while scrolling, one write per frame.
      </p>
    </Section>
  )
}
