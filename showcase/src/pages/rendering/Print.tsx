import { useRef } from 'react'
import { styles } from '@14islands/r3f-scroll-rig'

import { Stage } from '../../components/Stage'
import { PIN_COUNT, PRINTS, Pins } from '../../webgl/Pins'
import { images, small } from '../../data/images'
import s from './Print.module.css'

/** A halftone print that stands up, turns into another picture and lies down again */
export function Print() {
  const frame = useRef<HTMLDivElement>(null)
  return (
    <Stage
      id="print"
      length={6}
      label="InstancedBufferGeometry · one draw call"
      scene={(props) => <Pins {...props} frame={frame} />}
    >
      <div className={s.stage}>
        <div ref={frame} className={s.frame}>
          <img
            className={styles.hiddenWhenSmooth}
            src={small(PRINTS[0])}
            alt={images[PRINTS[0]].alt}
            crossOrigin="anonymous"
          />
        </div>
        <div className={`${s.text} ${s.first}`}>
          <h2 className="t-h2">{PIN_COUNT.toLocaleString('en')} pins, one draw call.</h2>
          <p className="t-body">
            Every dot of this print is the top of a cylinder. The vertex shader reads the photo and sets its size and
            its height. The bottom bar counts two calls while it's on screen. The other one is the post-processing pass.
          </p>
        </div>
        <div className={`${s.text} ${s.last}`} aria-hidden>
          <p className="t-h2">Same pins, next photo.</p>
        </div>
      </div>
    </Stage>
  )
}
