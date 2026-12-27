import type Lenis from 'lenis'
import type { ScrollCallback } from 'lenis'

import { useCanvasStore } from '../store'
import { ScrollToConfig, ScrollToTarget } from './SmoothScrollbarTypes'

export interface GlobalScrollbar {
  /** Set once, when it first mounts */
  order?: number
  enabled: boolean
  /** Undefined while its Lenis is being replaced */
  control?: {
    __lenis: Lenis
    scrollTo: (target: ScrollToTarget, options?: ScrollToConfig) => void
    onScroll: (cb: ScrollCallback) => () => void
  }
  /** Write its scroll position to the global scroll state */
  shareScroll?: () => void
}

const NO_CONTROL = { __lenis: undefined, scrollTo: () => {}, onScroll: () => () => {} }

// Every mounted scrollbar with `updateGlobalState`, in the order they mounted. `useScrollbar()` controls the last one.
// The order must not depend on effects that run again: scrollbars replace their Lenis together, in the order of the tree
const mounted: GlobalScrollbar[] = []
let count = 0

const current = (): GlobalScrollbar | undefined => mounted[mounted.length - 1]

export function addGlobalScrollbar(scrollbar: GlobalScrollbar) {
  const order = (scrollbar.order = scrollbar.order || ++count)
  const index = mounted.findIndex((other) => other.order! > order)
  mounted.splice(index === -1 ? mounted.length : index, 0, scrollbar)
  return () => {
    const wasCurrent = scrollbar === current()
    mounted.splice(mounted.indexOf(scrollbar), 1)
    scrollbar.control = undefined
    if (!wasCurrent) return
    shareControl()
    // the global scroll state still has the position of the one that left
    current()?.shareScroll?.()
  }
}

/** Put `scrollTo`, `onScroll` and Lenis of the current scrollbar in the store */
export function shareControl() {
  useCanvasStore.setState(current()?.control || NO_CONTROL)
}

/** Put `enabled` of the current scrollbar in the store and on `<html>` */
export function shareEnabled() {
  const scrollbar = current()
  const { classList } = document.documentElement
  classList.toggle('js-smooth-scrollbar-enabled', !!scrollbar && scrollbar.enabled)
  classList.toggle('js-smooth-scrollbar-disabled', !!scrollbar && !scrollbar.enabled)
  // stays as it was without a scrollbar: a page transition may unmount one page before the next one mounts
  if (scrollbar) useCanvasStore.setState({ hasSmoothScrollbar: scrollbar.enabled })
}
