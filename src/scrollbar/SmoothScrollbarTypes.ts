import { ReactElement } from 'react'
import type Lenis from 'lenis'

export type ScrollCallback = (props: {
  scroll: number
  limit: number
  velocity: number
  direction: number
  progress: number
}) => void

export interface ScrollData {
  y: number
  x: number
  limit: number
  velocity: number
  progress: number
  direction: number
  scrollDirection?: string
}

// what Lenis' scrollTo takes: a position, selector or element, and its options (offset, immediate, duration, lock...)
export type ScrollToTarget = Parameters<Lenis['scrollTo']>[0]
export type ScrollToConfig = NonNullable<Parameters<Lenis['scrollTo']>[1]>

export interface ISmoothScrollbar {
  children?: (props: any) => ReactElement
  enabled?: boolean
  locked?: boolean
  scrollRestoration?: ScrollRestoration
  disablePointerOnScroll?: boolean
  horizontal?: boolean
  scrollInContainer?: boolean
  updateGlobalState?: boolean
  onScroll?: ScrollCallback
  config?: object
  invalidate?: () => void
  addEffect?: (cb: any) => () => void
}
