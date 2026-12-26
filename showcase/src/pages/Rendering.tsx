import { useEffect, useRef, useState } from 'react'
import { styles, useCanvas, useCanvasStore } from '@14islands/r3f-scroll-rig'

import { invalidate } from '../canvas/invalidate'
import { Page } from '../components/chapter/Page'
import { ChapterHero } from '../components/chapter/ChapterHero'
import { NextChapter } from '../components/chapter/NextChapter'
import { Section } from '../components/chapter/Section'
import { Figure, FigureScene } from '../components/Figure'
import f from '../components/Figure.module.css'
import { Segmented } from '../components/demo/Segmented'
import { frames, onFrame } from '../canvas/stage'
import { useUI, type PostEffect } from '../hooks/useUI'
import { Print } from './rendering/Print'
import { chapterByPath } from '../data/chapters'
import { images, small, srcSet, type ImageId } from '../data/images'
import type { ImageSettings } from '../webgl/ImagePlane'
import c from '../components/chapter/Chapter.module.css'
import s from './Rendering.module.css'

const chapter = chapterByPath('/rendering')!

export function RenderingPage() {
  // the print effect is a demo of this page: switch it off when leaving
  useEffect(() => () => useUI.setState({ post: 'none' }), [])
  return (
    <Page>
      <ChapterHero chapter={chapter} />
      <Print />
      <DemandSection />
      <PostSection />
      <TunnelSection />
      <ChildrenSection />
      <NextChapter chapter={chapter} />
    </Page>
  )
}

/* 05.1 frameloop="demand" ---------------------------------------------------------------------------------------- */

function DemandSection() {
  const count = useRef<HTMLSpanElement>(null)
  const ago = useRef<HTMLSpanElement>(null)
  const led = useRef<HTMLSpanElement>(null)
  const enhanced = useUI((s) => s.enhanced)

  useEffect(() => {
    const write = () => {
      if (count.current) count.current.textContent = String(frames.count).padStart(6, '0')
    }
    write()
    const off = onFrame(write)
    const timer = window.setInterval(() => {
      const ms = frames.last ? performance.now() - frames.last : 0
      if (ago.current) ago.current.textContent = ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`
      if (led.current) led.current.dataset.on = String(ms < 150)
    }, 100)
    return () => {
      off()
      window.clearInterval(timer)
    }
  }, [])

  return (
    <Section
      index="05.1"
      title="Drawn on request"
      api={['frameloop="demand"', 'invalidate()', 'requestRender()']}
      demo={
        <div className={`${s.demand} grid`}>
          <p className={`${s.counter} t-display t-mono`}>
            <span ref={count}>000000</span>
          </p>
          <div className={s.demandSide}>
            <dl className={`${c.readout} t-label`}>
              <dt>
                <span className={s.led} ref={led} data-on="false" /> last frame
              </dt>
              <dd ref={ago}>–</dd>
              <dt>frameloop</dt>
              <dd>demand</dd>
              <dt>globalRender</dt>
              <dd>false · EffectComposer</dd>
            </dl>
            <button className={`${c.control} t-label`} onClick={() => invalidate()} disabled={!enhanced}>
              invalidate() · one frame
            </button>
          </div>
        </div>
      }
    >
      <p>
        Stop scrolling and the counter stops. Every frame on this site has a reason: Lenis moving, a tween running, a
        pointer over a ripple, a texture arriving. Each of those asks with <code>invalidate()</code>, and the canvas
        draws once per request.
      </p>
      <p>
        With the rig's own render pass, <code>requestRender()</code> does the same for the global scene.
      </p>
    </Section>
  )
}

/* 05.2 Post processing ------------------------------------------------------------------------------------------- */

const effects: PostEffect[] = ['none', 'halftone', 'dither', 'pixel']

function PostSection() {
  const post = useUI((s) => s.post)
  const amount = useUI((s) => s.postAmount)
  return (
    <Section
      index="05.2"
      title="One pass over everything"
      api={['globalRender={false}', '<EffectComposer renderPriority={10}>']}
      demo={
        <div className={`${c.demo} grid`}>
          <div className={s.postControls}>
            <Segmented label="effect" options={effects} value={post} onChange={(p) => useUI.setState({ post: p })} />
            <label className={`${s.slider} t-label`}>
              <span className="fg-3">amount</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={amount}
                onChange={(e) => useUI.setState({ postAmount: +e.target.value })}
              />
              <span>{amount.toFixed(2)}</span>
            </label>
            <p className="t-small">
              Always on: velocity lens, chromatic split, film grain, and the curtain of the page transitions.
            </p>
          </div>
          <Figure
            image="concrete-diagonal"
            ratio={16 / 10}
            className={s.postFigure}
            sizes="(max-width: 800px) 100vw, 60vw"
            label="global scene → EffectComposer"
            caption={
              <>
                <span>
                  {post === 'none'
                    ? 'FinishEffect · CurtainEffect'
                    : `PrintEffect(${post}) · FinishEffect · CurtainEffect`}
                </span>
                <span className="fg-3">postprocessing · custom Effect classes</span>
              </>
            }
          />
        </div>
      }
    >
      <p>
        <code>globalRender={'{false}'}</code> turns off the rig's render pass. An EffectComposer at priority 10 renders
        the global scene after the ScrollScenes and their children have moved their meshes, then runs its effects. Pick
        one: it applies to every mesh on the canvas.
      </p>
    </Section>
  )
}

/* 05.3 Tunneling ------------------------------------------------------------------------------------------------- */

function TunnelSection() {
  const [slats, setSlats] = useState<3 | 6 | 12>(6)
  const [revealMode, setRevealMode] = useState<'blinds' | 'dissolve'>('blinds')
  const [grade, setGrade] = useState(0.3)
  const [replay, setReplay] = useState(0)
  const props = { slats, revealMode, grade: +grade.toFixed(2), replay }

  return (
    <Section
      index="05.3"
      title="Props cross over"
      api={['useCanvas(element, props)', '<UseCanvas {...props}>']}
      demo={
        <div className={`${c.demo} grid`}>
          <HookFigure image="pine-mist" className={s.tunnelFigure} settings={props} />
          <div className={s.tunnelSide}>
            <Segmented
              label="slats"
              options={[3, 6, 12] as const}
              value={slats}
              onChange={setSlats}
              format={(n) => `slats ${n}`}
            />
            <Segmented
              label="revealMode"
              options={['blinds', 'dissolve'] as const}
              value={revealMode}
              onChange={setRevealMode}
            />
            <label className={`${s.slider} t-label`}>
              <span className="fg-3">grade</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={grade}
                onChange={(e) => setGrade(+e.target.value)}
              />
              <span>{grade.toFixed(2)}</span>
            </label>
            <button className={`${c.control} t-label`} onClick={() => setReplay((r) => r + 1)}>
              replay reveal
            </button>
            <pre className={`${s.json} t-label`}>{JSON.stringify(props, null, 2)}</pre>
          </div>
        </div>
      }
    >
      <p>
        <code>useCanvas()</code> renders an element inside the GlobalCanvas while the component is mounted. The element
        renders once; the props object is tunneled to it and stays live, so these controls are ordinary React state on
        the DOM side.
      </p>
      <p>
        <code>&lt;UseCanvas&gt;</code> is the component form of the same thing: every other image on this site goes
        through it.
      </p>
    </Section>
  )
}

/** A Figure that tunnels with the useCanvas() hook instead of the <UseCanvas> component */
function HookFigure({ image, className, settings }: { image: ImageId; className?: string; settings: ImageSettings }) {
  const frame = useRef<HTMLDivElement>(null!)
  const img = useRef<HTMLImageElement>(null!)
  const info = images[image]

  // the element mounts once in the canvas; `settings` is merged into its props whenever a value changes
  useCanvas(<FigureScene track={frame} img={img} />, settings)

  return (
    <figure className={[f.figure, className].filter(Boolean).join(' ')}>
      <div
        ref={frame}
        className={f.frame}
        style={{ aspectRatio: String(4 / 3) }}
        data-proxy="useCanvas(<FigureScene />, settings)"
      >
        <img
          ref={img}
          className={styles.hiddenWhenSmooth}
          src={small(image)}
          srcSet={srcSet(image)}
          sizes="(max-width: 800px) 100vw, 50vw"
          alt={info.alt}
          width={info.width}
          height={info.height}
          crossOrigin="anonymous"
          decoding="async"
        />
      </div>
    </figure>
  )
}

/* 05.4 canvasChildren -------------------------------------------------------------------------------------------- */

function ChildrenSection() {
  const children = useCanvasStore((s) => s.canvasChildren)
  const entries = Object.entries(children)
  return (
    <Section
      index="05.4"
      title="What the canvas holds"
      api={['useCanvasStore', 'id', 'dispose={false}', 'inactive']}
      demo={
        <div className={`${c.demo} grid`}>
          <div className={s.table}>
            <div className={`${s.thead} t-label fg-3`}>
              <span>key</span>
              <span>users</span>
              <span>state</span>
              <span>props</span>
            </div>
            {entries.map(([key, child]) => {
              const persistent = key.startsWith('chapter:')
              const inactive = !!child.props.inactive
              const props = Object.keys(child.props).filter((k) => !['inactive', 'id', 'ref'].includes(k))
              return (
                <div key={key} className={`${s.trow} t-label`} data-inactive={inactive}>
                  <span className={persistent ? undefined : 'fg-3'}>{persistent ? key : key.slice(0, 8) + '…'}</span>
                  <span>{child.instances}</span>
                  <span className={inactive ? 'fg-3' : 'accent'}>{inactive ? 'inactive' : 'active'}</span>
                  <span className={s.props}>{props.join(' ') || '–'}</span>
                </div>
              )
            })}
          </div>
          <p className={`${s.tableNote} t-small`}>
            {entries.length} children. The six <code>chapter:</code> meshes were mounted by the canvas itself and never
            leave. Scroll this page and others come and go with their pages.
          </p>
        </div>
      }
    >
      <p>
        UseCanvas with an <code>id</code> shares one mesh between every component that names it. With{' '}
        <code>dispose={'{false}'}</code> it stays mounted when the last one unmounts and gets <code>inactive</code>:
        that's how the chapter images survive page changes and fly between them.
      </p>
    </Section>
  )
}
