// https://www.typescriptlang.org/docs/handbook/modules.html#ambient-modules
/// <reference path="../types/global.ts" preserve="true" />

import { useRef, useCallback, useEffect, useMemo, useState, MutableRefObject } from 'react'
import { useInView } from 'react-intersection-observer'
import { useWindowSize } from './useWindowSize'
import vecn from 'vecn'

import { useLayoutEffect } from '../hooks/useIsomorphicLayoutEffect'
import { mapLinear } from '../utils/math'
import { config } from '../config'
import { useCanvasStore } from '../store'
import { useScrollbar } from '../scrollbar/useScrollbar'
import type { ScrollData } from '../scrollbar/SmoothScrollbarTypes'

import type { Rect, Bounds, TrackerOptions, Tracker, ScrollState, UpdateCallback } from './useTrackerTypes'

export function updateBounds(bounds: Bounds, rect: Rect, scroll: ScrollData, size: any) {
  bounds.top = rect.top - (scroll.y || 0)
  bounds.bottom = rect.bottom - (scroll.y || 0)
  bounds.left = rect.left - (scroll.x || 0)
  bounds.right = rect.right - (scroll.x || 0)
  bounds.width = rect.width
  bounds.height = rect.height
  // move coordinate system so 0,0 is at center of screen
  bounds.x = bounds.left + rect.width * 0.5 - size.width * 0.5
  bounds.y = bounds.top + rect.height * 0.5 - size.height * 0.5
  // inverse Y, from the bottom edge of the canvas
  bounds.positiveYUpBottom = size.height * (1 + config.overscan) - bounds.bottom
}

export function updatePosition(position: vec3, bounds: Bounds, scaleMultiplier: number) {
  position.x = bounds.x * scaleMultiplier
  position.y = -1 * bounds.y * scaleMultiplier
}

/** For a scene that follows somebody else's tracker */
export const NO_ELEMENT = { current: null } as unknown as MutableRefObject<HTMLElement>

/**
 * Returns the current Scene position of the DOM element
 * based on initial getBoundingClientRect and scroll delta from start
 */
function useTracker(track: MutableRefObject<HTMLElement>, options?: TrackerOptions): Tracker {
  const size = useWindowSize()
  const { scroll, onScroll } = useScrollbar()
  const scaleMultiplier = useCanvasStore((state) => state.scaleMultiplier)
  const pageReflow = useCanvasStore((state) => state.pageReflow)
  const debug = useCanvasStore((state) => state.debug)

  // extend defaults with optional options
  const { rootMargin, threshold, autoUpdate, wrapper } = useMemo(() => {
    const target = { rootMargin: '0%', threshold: 0, autoUpdate: true } as TrackerOptions
    const opts = options || {}
    Object.keys(opts).map((key: string, index) => {
      if (opts[key] !== undefined) target[key] = opts[key]
    })
    return target
  }, [options])

  // check if element is in viewport
  const { ref, inView: inViewport } = useInView({ rootMargin, threshold })

  // bind useInView ref to current tracking element
  useLayoutEffect(() => {
    ref(track.current)
    // Since react-intersection-observer 11 the observation belongs to the ref callback, not the hook:
    // release it on unmount, or a later tracker of the same element never gets an initial entry
    return () => ref(null)
  }, [ref, track, track?.current])

  // Using state so it's reactive
  const [scale, setScale] = useState<vec3>(vecn.vec3(0, 0, 0))

  // Using ref because
  const scrollState: ScrollState = useRef({
    inViewport: false,
    progress: -1,
    visibility: -1,
    viewport: -1,
  }).current

  // DOM rect (initial position in pixels offset by scroll value on page load)
  // Using ref so we can calculate bounds & position without a re-render
  const rect = useRef({
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    width: 0,
    height: 0,
  }).current

  // expose internal ref as a reactive state as well
  const [reactiveRect, setReactiveRect] = useState<Rect>(rect)

  // bounding rect in pixels - updated by scroll
  const bounds = useRef({
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    width: 0,
    height: 0,
    x: 0,
    y: 0,
    positiveYUpBottom: 0,
  }).current

  // position in viewport units - updated by scroll
  const position = useRef(vecn.vec3(0, 0, 0)).current

  // Calculate bounding Rect as soon as it's available
  useLayoutEffect(() => {
    const _rect = track.current?.getBoundingClientRect()
    if (!_rect) return
    const initialY = wrapper ? (wrapper as HTMLElement).scrollTop : window.scrollY
    const initialX = wrapper ? (wrapper as HTMLElement).scrollLeft : window.scrollX
    rect.top = _rect.top + initialY
    rect.bottom = _rect.bottom + initialY
    rect.left = _rect.left + initialX
    rect.right = _rect.right + initialX
    rect.width = _rect.width
    rect.height = _rect.height
    setReactiveRect({ ...rect })
    setScale(vecn.vec3(rect?.width * scaleMultiplier, rect?.height * scaleMultiplier, 1))
    debug &&
      console.log(
        'useTracker.getBoundingClientRect:',
        rect,
        'intialScroll:',
        { initialY, initialX },
        'size:',
        size,
        'pageReflow:',
        pageReflow
      )
  }, [track, size, pageReflow, scaleMultiplier, debug])

  const update = useCallback(
    ({ onlyUpdateInViewport = false, scroll: overrideScroll }: UpdateCallback = {}) => {
      if (!track.current || (onlyUpdateInViewport && !scrollState.inViewport)) {
        return
      }

      const _scroll = overrideScroll || scroll

      updateBounds(bounds, rect, _scroll, size)
      updatePosition(position, bounds, scaleMultiplier)

      // scrollState setup based on scroll direction
      const isHorizontal = _scroll.scrollDirection === 'horizontal'
      const sizeProp = isHorizontal ? 'width' : 'height'
      const startProp = isHorizontal ? 'left' : 'top'

      // calculate progress of passing through viewport (0 = just entered, 1 = just exited)
      const pxInside = size[sizeProp] - bounds[startProp]
      scrollState.progress = mapLinear(pxInside, 0, size[sizeProp] + bounds[sizeProp], 0, 1) // percent of total visible distance
      scrollState.visibility = mapLinear(pxInside, 0, bounds[sizeProp], 0, 1) // percent of item height in view
      scrollState.viewport = mapLinear(pxInside, 0, size[sizeProp], 0, 1) // percent of window height scrolled since visible
    },
    [track, size, scaleMultiplier, scroll]
  )

  // update scrollState in viewport
  useLayoutEffect(() => {
    scrollState.inViewport = inViewport
    // update once more in case it went out of view
    update({ onlyUpdateInViewport: false })
    debug && console.log('useTracker.inViewport:', inViewport, 'update()')
  }, [inViewport])

  // re-run if the callback updated
  useLayoutEffect(() => {
    update({ onlyUpdateInViewport: false })
    debug && console.log('useTracker.update on resize/reflow')
  }, [update, pageReflow])

  // auto-update on scroll
  useEffect(() => {
    if (autoUpdate) return onScroll((_scroll) => update({ onlyUpdateInViewport: true }))
  }, [autoUpdate, update, onScroll])

  return {
    // Reactive props
    scale, // reactive scene scale - includes z-axis so it can be spread onto mesh directly
    inViewport, // reactive prop for when inside viewport
    // Non-reactive props (only updates on window resize)
    // Child values are updated on scroll
    rect: reactiveRect, // Dom rect
    bounds, // scrolled bounding rect in pixels
    position, // scrolled element position in viewport units
    scrollState, // scroll progress stats - not reactive
    // Utilities
    update, // optional - manually update tracker
  }
}

export { useTracker }
