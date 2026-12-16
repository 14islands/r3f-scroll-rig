import { Suspense, useEffect, useRef, useState, type RefObject } from 'react'
import { ScrollScene, UseCanvas, loadDeferred, useAsset, usePreloader, useScrollRig } from '@14islands/r3f-scroll-rig'
import type { Texture } from 'three'

import { Page } from '../components/chapter/Page'
import { ChapterHero } from '../components/chapter/ChapterHero'
import { NextChapter } from '../components/chapter/NextChapter'
import { Section } from '../components/chapter/Section'
import { ImagePlane } from '../webgl/ImagePlane'
import { deferredImages } from '../canvas/Canvas'
import { timeline } from '../chrome/timeline'
import { images, large, type ImageId } from '../data/images'
import { chapterByPath } from '../data/chapters'
import c from '../components/chapter/Chapter.module.css'
import s from './Loading.module.css'

const chapter = chapterByPath('/loading')!
const kb = (b = 0) => (b / 1024).toFixed(0) + ' KB'
const file = (url: string | string[]) => String(url).split('/').pop()

export function LoadingPage() {
  return (
    <Page>
      <ChapterHero chapter={chapter} />
      <ManifestSection />
      <DeferredSection />
      <TimelineSection />
      <NextChapter chapter={chapter} />
    </Page>
  )
}

/* 06.1 Manifest -------------------------------------------------------------------------------------------------- */

function ManifestSection() {
  const assets = usePreloader((s) => s.assets)
  const progress = usePreloader((s) => s.progress)
  const loaded = usePreloader((s) => s.loaded)
  const total = usePreloader((s) => s.total)
  const deferred = usePreloader((s) => s.deferred)
  const errors = usePreloader((s) => s.errors)
  const list = Object.values(assets)

  return (
    <Section
      index="06.1"
      title="A list, a signal, a number"
      api={['<PreloadAssets assets>', 'usePreloader()']}
      demo={
        <div className={`${c.demo} grid`}>
          <dl className={`${c.readout} ${s.summary} t-label`}>
            <dt>progress</dt>
            <dd className="accent">{progress.toFixed(3)}</dd>
            <dt>critical</dt>
            <dd>
              {loaded} / {total}
            </dd>
            <dt>deferred</dt>
            <dd>
              {deferred.loaded} / {deferred.total}
            </dd>
            <dt>errors</dt>
            <dd>{errors.length}</dd>
          </dl>
          <div className={s.table}>
            <div className={`${s.thead} t-label fg-3`}>
              <span>asset</span>
              <span>group</span>
              <span>size</span>
              <span>status</span>
            </div>
            {list.map((a) => (
              <div key={String(a.url)} className={`${s.trow} t-label`} data-status={a.status}>
                <span>{file(a.url)}</span>
                <span className={a.group === 'critical' ? undefined : 'fg-3'}>{a.group}</span>
                <span className="fg-3">{kb(a.bytesTotal)}</span>
                <span className={s.status}>{a.status}</span>
              </div>
            ))}
          </div>
        </div>
      }
    >
      <p>
        PreloadAssets takes a manifest. The critical group gates <code>ready</code>; progress is weighted by bytes (the
        sizes are in the manifest, so it's exact from the first frame). Loaded textures go to the GPU before{' '}
        <code>ready</code> turns true.
      </p>
      <p>The chapter images are critical. The gallery below is deferred and waits for you.</p>
    </Section>
  )
}

/* 06.2 Deferred group -------------------------------------------------------------------------------------------- */

function DeferredSection() {
  const deferred = usePreloader((s) => s.deferred)
  const [started, setStarted] = useState(false)
  const done = deferred.total > 0 && deferred.loaded === deferred.total

  return (
    <Section
      index="06.2"
      title="Later, on request"
      api={['deferred="manual"', 'loadDeferred()', 'useAsset(url)']}
      demo={
        <>
          <div className={`${s.deferredBar} grid`}>
            <button
              className={`${c.control} t-label`}
              aria-pressed={started}
              disabled={started}
              onClick={() => {
                loadDeferred()
                setStarted(true)
              }}
            >
              {done ? 'loaded' : started ? 'loading…' : 'loadDeferred()'}
            </button>
            <p className="t-label">
              <span className="fg-3">deferred </span>
              {deferred.loaded} / {deferred.total}
              <span
                className={c.meter}
                style={{ ['--v' as string]: deferred.total ? deferred.loaded / deferred.total : 0 }}
              />
            </p>
          </div>
          <div className={`${s.gallery} grid`}>
            {deferredImages.map((id, i) => (
              <Tile key={id} id={id} index={i} />
            ))}
          </div>
        </>
      }
    >
      <p>
        With <code>deferred="manual"</code> the second group waits for <code>loadDeferred()</code>, so it never competes
        with the first screen. Each tile reads its texture with <code>useAsset</code>: undefined until it arrives, no
        suspense, the rest of the canvas keeps drawing.
      </p>
    </Section>
  )
}

function Tile({ id, index }: { id: ImageId; index: number }) {
  const el = useRef<HTMLDivElement>(null)
  const status = usePreloader((s) => s.assets[large(id)]?.status ?? 'queued')
  const { hasSmoothScrollbar } = useScrollRig()
  return (
    <figure className={s.tile} style={{ ['--i' as string]: index }}>
      <div ref={el} className={s.tileFrame} data-proxy={`useAsset("${id}-1600.jpg")`} data-status={status}>
        <span className={`${s.tileStatus} t-label`}>{status}</span>
      </div>
      <figcaption className={`${s.tileCaption} t-label`}>
        <span>{String(index + 1).padStart(2, '0')}</span>
        <span className="fg-3">{images[id].credit}</span>
      </figcaption>
      {hasSmoothScrollbar && (
        <UseCanvas>
          <TileScene track={el as RefObject<HTMLElement>} url={large(id)} />
        </UseCanvas>
      )}
    </figure>
  )
}

function TileScene({ track, url }: { track: RefObject<HTMLElement>; url: string }) {
  return (
    <ScrollScene track={track as any}>
      {(props) => (
        <Suspense fallback={null}>
          <TileImage url={url} {...props} />
        </Suspense>
      )}
    </ScrollScene>
  )
}

function TileImage({ url, ...props }: any) {
  const texture = useAsset<Texture>(url)
  if (!texture) return null
  return (
    <ImagePlane
      texture={texture}
      revealMode="dissolve"
      parallax={0.08}
      revealDelay={0}
      revealDuration={1.4}
      {...props}
    />
  )
}

/* 06.3 Timeline -------------------------------------------------------------------------------------------------- */

type Row = { label: string; start: number; end: number }
type Event = { t: number; label: string }

function TimelineSection() {
  const [rows, setRows] = useState<Row[]>([])
  const [events, setEvents] = useState<Event[]>([])
  const ready = usePreloader((s) => s.ready)

  useEffect(() => {
    const critical = Object.values(usePreloader.getState().assets)
      .filter((a) => a.group === 'critical')
      .map((a) => String(a.url))
    const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[]
    setRows(
      entries
        .filter((e) => critical.some((u) => e.name.endsWith(u)))
        .map((e) => ({ label: file(e.name)!, start: e.startTime, end: e.responseEnd }))
        .sort((a, b) => a.start - b.start)
        // the first request per file: a later one is a DOM <img> revalidating it (a 304, a few hundred bytes)
        .filter((r, i, all) => all.findIndex((o) => o.label === r.label) === i)
    )
    setEvents(
      [
        { t: timeline.ready, label: 'ready' },
        { t: timeline.compiled, label: 'compileScene()' },
        { t: timeline.intro, label: 'loader leaves' },
      ].filter((e) => e.t > 0)
    )
  }, [ready])

  const span = Math.max(1, ...rows.map((r) => r.end), ...events.map((e) => e.t)) * 1.06
  const x = (t: number) => `${(t / span) * 100}%`
  return (
    <Section
      index="06.3"
      title="The first second"
      api={['assetsReady()', 'compileScene()', 'onReady']}
      demo={
        <div className={`${s.timeline} grid`}>
          <div className={`${s.waterfall} t-label`} data-proxy="PerformanceResourceTiming · this visit">
            <div className={s.lanes}>
              {rows.map((r, i) => (
                <div key={r.label + i} className={s.lane}>
                  <span className={s.laneLabel}>{r.label}</span>
                  <span className={s.track}>
                    <span
                      className={s.bar}
                      style={{ left: x(r.start), width: `calc(${x(r.end - r.start)} + 1px)`, ['--i' as string]: i }}
                    />
                    <span className={`${s.barTime} fg-3`} style={{ left: x(r.end) }}>
                      {Math.round(r.end)}
                    </span>
                  </span>
                </div>
              ))}
            </div>
            <div className={s.events}>
              {events.map((e, i) => (
                <span key={e.label} className={s.event} style={{ left: x(e.t), ['--i' as string]: i }}>
                  <span>
                    {e.label} {Math.round(e.t)}
                  </span>
                </span>
              ))}
            </div>
            <div className={`${s.axisLabels} fg-3`}>
              <span>0 ms · navigation</span>
              <span>{Math.round(span)} ms</span>
            </div>
          </div>
          <dl className={`${c.readout} ${s.timelineReadout} t-label`}>
            <dt>compileScene()</dt>
            <dd>{timeline.compileMs ? Math.round(timeline.compileMs) + ' ms' : '–'}</dd>
            <dt>ready at</dt>
            <dd>{timeline.ready ? Math.round(timeline.ready) + ' ms' : '–'}</dd>
          </dl>
        </div>
      }
    >
      <p>
        When <code>ready</code> turns true, the loader calls <code>compileScene()</code>: it compiles the shaders of
        every mesh in the scene, hidden ones included, before anything animates. The first page suspends on a promise
        until the loader has gone, the same pattern as suspending a route on <code>assetsReady()</code>.
      </p>
    </Section>
  )
}
