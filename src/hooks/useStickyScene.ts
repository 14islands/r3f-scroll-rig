import { useCallback, useEffect, useMemo, useRef, useState, MutableRefObject } from 'react'
import { invalidate } from '@react-three/fiber'
import vecn from 'vecn'

import { useLayoutEffect } from './useIsomorphicLayoutEffect'
import { useWindowSize } from './useWindowSize'
import { useTracker, updateBounds, updatePosition } from './useTracker'
import { useScrollbar } from '../scrollbar/useScrollbar'
import { useCanvasStore } from '../store'
import { config } from '../config'
import { holdCanvas } from '../holdCanvas'
import { findSticky, measureSticky, type StickyMeasure } from '../utils/measureSticky'
import type { Bounds, Rect, StickySceneOptions, StickyTracker } from './useTrackerTypes'

/**
 * `useTracker` for an element that is `position: sticky`, or inside of one. `position` and `bounds` stop where the
 * browser stops the element, `scrollState.pinned` goes from 0 when it sticks to 1 when it lets go, and a canvas with
 * `scrollWithPage` is held still in between.
 *
 * Pass the result as `tracker` to a ScrollScene or ViewportScrollScene, read it in your own useFrame, or ignore it if
 * all you want is to hold the canvas.
 */
export function useStickyScene(
  track: MutableRefObject<HTMLElement>,
  { hold = true, fillViewport = false, rootMargin, threshold, wrapper }: StickySceneOptions = {}
): StickyTracker {
  const size = useWindowSize()
  const { scroll, onScroll } = useScrollbar()
  const scaleMultiplier = useCanvasStore((state) => state.scaleMultiplier)
  const pageReflow = useCanvasStore((state) => state.pageReflow)

  // The parent of the sticky element: the whole distance it can travel. Before useTracker, which measures it.
  // Looked up again on resize: a media query can turn sticky on and off
  const areaRef = useMemo(() => ({ current: null }) as unknown as MutableRefObject<HTMLElement>, [track])
  const sticky = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    if (!track.current) return
    sticky.current = findSticky(track.current)
    areaRef.current = sticky.current?.parentElement || track.current
  }, [track, areaRef, size, pageReflow])

  // with overscan the canvas shows more than the viewport: draw what's there
  const area = useTracker(areaRef, { rootMargin: rootMargin ?? `${config.overscan * 100}%`, threshold, wrapper })
  const scrollState = area.scrollState as StickyTracker['scrollState']
  scrollState.pinned ??= 0

  const measured = useRef<StickyMeasure | undefined>(undefined)
  const [rect, setRect] = useState<Rect>({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 })
  const [scale, setScale] = useState<vec3>(vecn.vec3(0, 0, 0))
  const bounds = useRef<Bounds>({ ...rect, x: 0, y: 0, positiveYUpBottom: 0 }).current
  const position = useRef(vecn.vec3(0, 0, 0)).current
  const current = useRef<Rect>({ ...rect }).current

  const update = useCallback(() => {
    if (!measured.current) return
    const { rect, start, end } = measured.current
    const travelled = Math.min(Math.max(scroll.y - start, 0), end - start)
    Object.assign(current, rect)
    current.top += travelled
    current.bottom += travelled
    updateBounds(bounds, current, scroll, size)
    updatePosition(position, bounds, scaleMultiplier)
    scrollState.pinned = end > start ? travelled / (end - start) : Number(scroll.y > start)
  }, [scroll, size, scaleMultiplier])

  useLayoutEffect(() => {
    if (!track.current) return
    const container = wrapper as HTMLElement | undefined
    const x = container ? container.scrollLeft : window.scrollX
    const y = container ? container.scrollTop : window.scrollY
    const next = measureSticky(track.current, sticky.current, { x, y })
    if (fillViewport) {
      // as if the sticky element covered the window
      const { width, height } = size
      const box = areaRef.current.getBoundingClientRect()
      const top = box.top + y
      const left = box.left + x + (box.width - width) / 2
      next.rect = { top, left, width, height, right: left + width, bottom: top + height }
      next.start = top
      next.end = Math.max(top, top + box.height - height)
    }
    measured.current = next
    setRect(next.rect)
    setScale(vecn.vec3(next.rect.width * scaleMultiplier, next.rect.height * scaleMultiplier, 1))
    update()
    invalidate() // measured outside of scrolling: nobody else asks for a frame
    // before the page gets there: the browser then stops the canvas in the same moment as the element
    holdCanvas(measured, hold && next.end > next.start && { start: next.start, end: next.end })
  }, [track, areaRef, size, pageReflow, scaleMultiplier, fillViewport, hold, wrapper, update])

  useEffect(() => () => holdCanvas(measured, false), [])

  // once more when it goes out of view: it can have jumped there
  useLayoutEffect(update, [area.inViewport])
  useEffect(() => onScroll(() => void (scrollState.inViewport && update())), [onScroll, update])

  return {
    scale,
    inViewport: area.inViewport,
    rect,
    bounds,
    position,
    scrollState,
    update,
    area: { ...area, track: areaRef },
  }
}
