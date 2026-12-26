import { useEffect, useMemo, useRef, useState } from 'react'
import { styles } from '@14islands/r3f-scroll-rig'
import { usePageTransition } from '@14islands/react-page-transitions'

import { invalidate } from '../../canvas/invalidate'
import { Stage } from '../../components/Stage'
import { StageViewport } from '../../webgl/StageViewport'
import { House, HouseDrawing, drawings, type Lens } from '../../webgl/viewports/House'
import { onFrame } from '../../canvas/stage'
import { easeInOutCubic } from '../../canvas/tween'
import { useScrollTo } from '../../hooks/useScrollTo'
import { isTouch } from '../../hooks/device'
import s from './Drawings.module.css'

const SCREENS = 7

/** One model, four drawings. Scroll moves the camera and the lens, the model never changes. */
export function Drawings() {
  const scrollTo = useScrollTo()
  const { transitionState } = usePageTransition()
  const visible = transitionState === 'entered' || transitionState === 'appeared'
  const [now, setNow] = useState(0)
  const lens = useMemo<Lens>(() => ({ fov: 2, distance: 0 }), [])
  const pointer = useMemo(() => ({ x: 0, y: 0 }), [])
  const root = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const fov = useRef<HTMLSpanElement>(null)
  const distance = useRef<HTMLSpanElement>(null)

  useEffect(
    () =>
      onFrame(() => {
        if (!fov.current || !distance.current) return
        fov.current.textContent = `${lens.fov.toFixed(1)}°`
        distance.current.textContent = lens.distance.toFixed(lens.distance < 10 ? 1 : 0)
      }),
    []
  )

  // sections of the scroll, not jumps of the camera: the trip between two drawings plays on the way
  const go = (at: number) => {
    const area = root.current!.closest<HTMLElement>('[id]')!
    const top = area.getBoundingClientRect().top + window.scrollY
    scrollTo(top + at * (area.offsetHeight - root.current!.offsetHeight), { duration: 2.4, easing: easeInOutCubic })
  }

  const look = (e: React.PointerEvent) => {
    if (isTouch) return
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1
    pointer.y = (e.clientY / window.innerHeight) * 2 - 1
    invalidate()
  }

  return (
    <Stage
      id="drawings"
      length={SCREENS}
      label="A viewport on a sticky element"
      onProgress={(p) => setNow(p < 0.2 ? 0 : p < 0.49 ? 1 : p < 0.88 ? 2 : 3)}
      scene={(stage) => (
        <StageViewport {...stage} el={frame} visible={visible}>
          {(camera) => <House stage={stage.stage} camera={camera} lens={lens} pointer={pointer} />}
        </StageViewport>
      )}
    >
      <div ref={root} className={s.stage} onPointerMove={look}>
        <div ref={frame} className={s.frame} data-proxy="renderViewport()">
          <HouseDrawing className={`${s.svg} ${styles.hiddenWhenSmooth}`} />
        </div>
        <div className={s.title}>
          <div className={s.names} data-now={now}>
            {drawings.map((d) => (
              <div key={d.name} aria-hidden={drawings[now] !== d}>
                <h2 className="t-h2">{d.name}</h2>
                <p className="t-small">{d.note}</p>
              </div>
            ))}
          </div>
          <p className={`${s.lens} t-label`}>
            <span className="fg-3">fov</span> <span ref={fov}>1.0°</span>
            <span className="fg-3">distance</span> <span ref={distance}>0</span>
          </p>
          <nav className={`${s.nav} t-label`} aria-label="Drawings">
            {drawings.map((d, i) => (
              <button key={d.name} onClick={() => go(d.at)} aria-current={now === i}>
                {d.name}
              </button>
            ))}
          </nav>
        </div>
      </div>
    </Stage>
  )
}
