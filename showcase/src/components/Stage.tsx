import {
  createContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react'
import { UseCanvas, useScrollRig, useScrollbar, useTracker } from '@14islands/r3f-scroll-rig'
import { MathUtils } from 'three'

import { invalidate } from '../canvas/invalidate'
import { useScrollTick } from './demo/useScrollTick'
import { StageCanvas, type StageSceneProps } from '../webgl/StageScene'
import { transition } from '../canvas/stage'
import { holdCanvas } from '../canvas/hold'
import { useUI } from '../hooks/useUI'
import s from './Stage.module.css'

/** Read every frame by the scene and by the DOM overlay. Never triggers a render. */
export type StageState = {
  p: number // 0 when it starts to stick, 1 when it lets go
  top: number // px from the top of the window to the top of the pinned element
  shown: number // 0..1, how much of it is on screen
}

export type StageContextValue = { stage: StageState; root: RefObject<HTMLElement | null> }
/** For anything inside a stage that has to know where the stage is */
export const StageContext = createContext<StageContextValue | null>(null)

type Props = {
  id?: string
  length: number // height of the area in screens. The stage holds still for one less. Without the canvas it's always 1
  label?: string
  className?: string
  style?: CSSProperties
  scene?: (props: StageSceneProps) => ReactNode
  onProgress?: (p: number, el: HTMLElement) => void
  children?: ReactNode
}

/**
 * A full screen that holds still while the page scrolls: `position: sticky` in a tall area. One tracker on the area
 * gives the progress. The DOM inside reads it as the CSS variable `--p`, the scene as `stage.p`.
 */
export function Stage({ id, length, label, className, style, scene, onProgress, children }: Props) {
  const area = useRef<HTMLDivElement>(null)
  const sticky = useRef<HTMLDivElement>(null)
  const { hasSmoothScrollbar } = useScrollRig()
  const enhanced = useUI((state) => state.enhanced)
  const { scroll, enabled } = useScrollbar()
  const { rect, inViewport } = useTracker(area as RefObject<HTMLElement>, { rootMargin: '15%' })
  const stage = useRef<StageState>({ p: 0, top: 0, shown: 0 }).current
  const context = useMemo(() => ({ stage, root: sticky }), [stage])
  const [size, setSize] = useState({ width: 0, height: 0 })

  const write = () => {
    const el = sticky.current
    if (!el || !size.height) return
    const top = rect.top - (enabled && !transition.active ? scroll.y : window.scrollY)
    const travel = rect.height - size.height
    stage.p = travel > 1 ? MathUtils.clamp(-top / travel, 0, 1) : 0
    // scrolling in, stuck, scrolling out
    stage.top = top > 0 ? top : Math.min(0, top + travel)
    stage.shown = 1 - Math.min(1, Math.abs(stage.top) / size.height)
    el.style.setProperty('--p', stage.p.toFixed(4))
    onProgress?.(stage.p, el)
  }

  useLayoutEffect(() => {
    const el = sticky.current!
    setSize((prev) =>
      prev.width === el.offsetWidth && prev.height === el.offsetHeight
        ? prev
        : { width: el.offsetWidth, height: el.offsetHeight }
    )
  }, [rect])

  useScrollTick(write)
  // measured again, or back on screen after a jump
  useLayoutEffect(() => {
    write()
    invalidate()
  }, [size, rect, inViewport])
  // on touch the canvas scrolls with the page: hold it still while the stage does
  useLayoutEffect(() => {
    const travel = rect.height - size.height
    holdCanvas(stage, size.height > 0 && travel > 1 && { start: rect.top, end: rect.top + travel })
  }, [rect, size])
  useEffect(() => () => holdCanvas(stage, false), [])

  return (
    <div ref={area} id={id} className={s.area} style={{ height: `${(enhanced ? length : 1) * 100}svh` }}>
      <div
        ref={sticky}
        className={[s.sticky, className].filter(Boolean).join(' ')}
        style={style}
        data-proxy={label ?? 'position: sticky'}
      >
        <StageContext value={context}>{children}</StageContext>
      </div>
      {hasSmoothScrollbar && scene && (
        <UseCanvas stage={stage} root={sticky} visible={inViewport} size={size} scene={scene}>
          <StageCanvas {...({} as Parameters<typeof StageCanvas>[0])} />
        </UseCanvas>
      )}
    </div>
  )
}
