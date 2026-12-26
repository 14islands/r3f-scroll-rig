import { useMemo, useRef } from 'react'
import { styles } from '@14islands/r3f-scroll-rig'

import { invalidate } from '../../canvas/invalidate'
import { Stage } from '../../components/Stage'
import { PHOTO, Papercut, papercutAt, sheets, type PapercutState } from '../../webgl/Papercut'
import { images, large, small } from '../../data/images'
import { isSmall, isTouch } from '../../hooks/device'
import s from './Paper.module.css'

// the average brightness of each sheet in the photo
const tones = ['#c9dbe2', '#b3ccd6', '#94b3c0', '#4f8195', '#0e5674']

/** A photo cut along its ridges. Scroll pulls the sheets apart, looks at them from the side and walks through. */
export function Paper() {
  const frame = useRef<HTMLDivElement>(null)
  const values = useRef<(HTMLElement | null)[]>([])
  const state = useMemo<PapercutState>(() => ({ spread: 0, turn: 0, fly: 0, look: { x: 0, y: 0 } }), [])
  const look = (e: React.PointerEvent) => {
    if (isTouch) return
    state.look.x = (e.clientX / window.innerWidth) * 2 - 1
    state.look.y = (e.clientY / window.innerHeight) * 2 - 1
    invalidate()
  }
  return (
    <Stage
      id="paper"
      length={6}
      label="ScrollScene children · one texture, five meshes"
      onProgress={(p) => {
        papercutAt(p, state)
        sheets.forEach((sheet, i) => {
          const el = values.current[i]
          if (el) el.textContent = `z −${(sheet.z * state.spread * 1.15).toFixed(2)}`
        })
      }}
      scene={(props) => <Papercut {...props} frame={frame} state={state} />}
    >
      <div className={s.stage} onPointerMove={look}>
        <div ref={frame} className={s.frame}>
          <img
            className={styles.hiddenWhenSmooth}
            src={isSmall ? small(PHOTO) : large(PHOTO)}
            alt={images[PHOTO].alt}
            crossOrigin="anonymous"
          />
        </div>
        <div className={s.text}>
          <h2 className="t-h2">Fog is a depth map.</h2>
          <p className="t-body">
            Haze makes a ridge lighter the further away it is. That's enough to cut this photo into five sheets and sort
            them. Each one grows with its distance, so from the front you still see the photo while they move apart.
          </p>
        </div>
        <p className={`${s.end} t-h1`}>Every photo below runs one shader.</p>
        <div className={`${s.list} t-label`} aria-hidden>
          {sheets.map((sheet, i) => (
            <Row key={sheet.name} tone={tones[i]} name={sheet.name} set={(el) => void (values.current[i] = el)} />
          ))}
        </div>
      </div>
    </Stage>
  )
}

function Row({ tone, name, set }: { tone: string; name: string; set: (el: HTMLElement | null) => void }) {
  return (
    <>
      <i style={{ background: tone }} />
      <span className="fg-2">{name}</span>
      <span ref={set}>z −0.00</span>
    </>
  )
}
