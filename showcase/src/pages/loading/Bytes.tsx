import { useRef, useState } from 'react'
import { loadDeferred, styles, usePreloader } from '@14islands/r3f-scroll-rig'

import { Stage } from '../../components/Stage'
import { HEAVIEST, Weights, phase, weights } from '../../webgl/Weights'
import { images, small } from '../../data/images'
import c from '../../components/chapter/Chapter.module.css'
import s from './Bytes.module.css'

/** The preload manifest as a chart, as solids and as a gallery. The button starts the deferred group, and so does scrolling on. */
export function Bytes() {
  const root = useRef<HTMLDivElement>(null)
  const chart = useRef<HTMLDivElement>(null)
  const wall = useRef<HTMLDivElement>(null)
  const deferred = usePreloader((state) => state.deferred)
  const [started, setStarted] = useState(false)
  const start = () => {
    loadDeferred() // a second call does nothing
    setStarted(true)
  }
  const done = deferred.total > 0 && deferred.loaded === deferred.total
  return (
    <Stage
      id="bytes"
      length={6}
      label="useAsset(url) per box"
      onProgress={(p) => {
        if (root.current) root.current.dataset.step = String(Math.round(phase(p)))
        // the wall needs its photos
        if (phase(p) > 1.15) start()
      }}
      scene={(props) => <Weights {...props} chart={chart} wall={wall} />}
    >
      <div ref={root} className={s.stage}>
        <div className={`${s.head} grid`}>
          <h2 className={`${s.title} t-h2`}>Eighteen photos, drawn to scale.</h2>
          <p className={`${s.text} t-body`}>
            The height of a bar is the weight of its file. Six are critical: the loader waited for them.{' '}
            {done ? 'The other twelve just arrived.' : 'The outlines load when you press the button or scroll on.'}
          </p>
          <div className={`${s.action} t-label`}>
            <button className={c.control} disabled={started || done} onClick={start}>
              {done ? 'loaded' : started ? 'loading' : 'loadDeferred()'}
            </button>
            <span className="fg-3">
              deferred {deferred.loaded} / {deferred.total}
            </span>
          </div>
        </div>
        <div ref={wall} className={s.wall} />
        <div ref={chart} className={s.chart}>
          {weights.map(({ id, bytes }) => (
            <div
              key={id}
              className={`${s.bar} ${styles.hiddenWhenSmooth}`}
              style={{ height: `${(bytes / HEAVIEST) * 100}%` }}
            >
              <img src={small(id)} alt={images[id].alt} loading="lazy" crossOrigin="anonymous" />
            </div>
          ))}
        </div>
        <div className={`${s.labels} t-label`} aria-hidden>
          {weights.map(({ id, bytes, group }) => (
            <span key={id} className={group === 'critical' ? undefined : 'fg-3'}>
              {Math.round(bytes / 1024)}
            </span>
          ))}
        </div>
      </div>
    </Stage>
  )
}
