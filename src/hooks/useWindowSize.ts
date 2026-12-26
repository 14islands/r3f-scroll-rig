import { useState, useEffect } from 'react'

import { config } from '../config'

const isBrowser = typeof window !== 'undefined'
const CANVAS_ID = 'ScrollRig-canvas'

export interface WindowSize {
  width: number
  height: number
}

type ConfigProps = {
  debounce?: number
}

/*
 * Shared size source for all hook instances: one ResizeObserver (or one resize listener)
 * no matter how many trackers are mounted.
 *
 * Measures the canvas if we can find it, since 100vh !== window.innerHeight on mobile,
 * otherwise the window. The canvas' overscan is outside of the viewport and not part of the size.
 */
let size: WindowSize = {
  width: isBrowser ? window.innerWidth : Infinity,
  height: isBrowser ? window.innerHeight : Infinity,
}
const listeners = new Set<() => void>()
let observedCanvas: HTMLElement | null = null
let observer: ResizeObserver | undefined

function disconnect() {
  observer?.disconnect()
  observer = undefined
  window.removeEventListener('resize', measure)
  observedCanvas = null
}

function connect() {
  disconnect()
  observedCanvas = document.getElementById(CANVAS_ID)
  if (observedCanvas) {
    observer = new ResizeObserver(measure)
    observer.observe(observedCanvas)
  } else {
    window.addEventListener('resize', measure)
  }
}

function measure() {
  const canvasEl = document.getElementById(CANVAS_ID)
  // canvas was mounted or unmounted since we connected
  if (canvasEl !== observedCanvas) connect()

  const width = canvasEl ? canvasEl.clientWidth : window.innerWidth
  const height = canvasEl ? Math.round(canvasEl.clientHeight / (1 + 2 * config.overscan)) : window.innerHeight

  if (width !== size.width || height !== size.height) {
    size = { width, height }
    listeners.forEach((listener) => listener())
  }
}

// trailing-edge debounce (a timeout even for 0ms, like the debounce package it replaces)
function debounced(fn: () => void, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined
  const call = () => {
    clearTimeout(timer)
    timer = setTimeout(fn, ms)
  }
  call.clear = () => clearTimeout(timer)
  return call
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (listeners.size === 1) connect()
  measure()
  return () => {
    listeners.delete(listener)
    if (!listeners.size) disconnect()
  }
}

/*
 * Triggers a resize only if the Canvas DOM element changed dimensions - not on window resize event
 *
 * This is to avoid costly re-renders when the URL bar is scrolled away on mobile
 *
 * Based on: https://usehooks.com/useWindowSize/
 */
export function useWindowSize({ debounce = 0 }: ConfigProps = {}) {
  const [windowSize, setWindowSize] = useState<WindowSize>(() =>
    // reuse the shared measurement if another hook is already subscribed
    listeners.size
      ? size
      : {
          width: isBrowser ? window.innerWidth : Infinity,
          height: isBrowser ? window.innerHeight : Infinity,
        }
  )

  useEffect(() => {
    const sync = () => setWindowSize((prev) => (prev.width === size.width && prev.height === size.height ? prev : size))
    const debouncedSync = debounced(sync, debounce)
    const unsubscribe = subscribe(debouncedSync)
    // update state right away with the current size
    sync()
    return () => {
      debouncedSync.clear()
      unsubscribe()
    }
  }, [debounce])

  return windowSize
}
