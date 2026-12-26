import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'

import { useLayoutEffect } from '../hooks/useIsomorphicLayoutEffect'
import { useCanvasStore } from '../store'
import { closestHold, onHoldChange, type HoldRange } from '../holdCanvas'

interface ICanvasPosition {
  element: () => HTMLElement | null
  scrollWithPage: boolean
  overscan: number
  eventPrefix?: string
}

/**
 * Moves the canvas with the page (`scrollWithPage` on the GlobalCanvas).
 *
 * Native scrolling (touch, keyboard, dragging the scrollbar) runs in the browser's compositor. The page moves on screen
 * before the main thread hears about it, so meshes on a fixed canvas trail behind their DOM elements. Here the canvas
 * is part of the page: after every frame it sits at the scroll position the frame was drawn for. Until the next frame
 * arrives, the compositor moves canvas and DOM together and the meshes stay on their elements.
 *
 * Sticky elements stop moving in the middle of a scroll, also without waiting for the main thread. So the canvas is
 * sticky too, in a rail that starts and ends where the element does (`holdCanvas`): the compositor stops both at once.
 * Only the rail and the transform ever change. Switching the canvas between `fixed` and `absolute` instead makes the
 * browser rebuild its layer, which shows as a blink.
 */
export const CanvasPosition = ({ element, scrollWithPage, overscan, eventPrefix }: ICanvasPosition) => {
  const size = useThree((s) => s.size)
  const get = useThree((s) => s.get)
  const setEvents = useThree((s) => s.setEvents)
  const invalidate = useThree((s) => s.invalidate)
  const pageReflow = useCanvasStore((state) => state.pageReflow)
  // left, top: where the clipping parent starts on the page (0, 0 unless the body has a margin)
  // stickyTop, height: the canvas' own box. rail: the range the rail is set to
  const layout = useRef({ left: 0, top: 0, stickyTop: 0, height: 0, rail: undefined as HoldRange | undefined }).current

  const place = () => {
    const el = element()
    if (!el || !scrollWithPage) return
    // the scroll position the trackers used in this frame
    const { scroll, hasSmoothScrollbar } = useCanvasStore.getState()
    const y = hasSmoothScrollbar ? scroll.y : window.scrollY
    const x = hasSmoothScrollbar ? scroll.x : window.scrollX

    const range = closestHold(y)
    if (range !== layout.rail) {
      layout.rail = range
      const rail = el.parentElement!
      rail.style.top = `${range.start - layout.top + layout.stickyTop}px`
      rail.style.height = `${range.end - range.start + layout.height}px`
    }
    // what's left after the browser moved the canvas along the rail
    const held = Math.min(Math.max(y - range.start, 0), range.end - range.start)
    el.style.transform = `translate3d(${x - layout.left}px, ${y - range.start - held}px, 0)`
  }

  useLayoutEffect(() => {
    const el = element()
    if (!el) return
    const rail = el.parentElement!
    if (!scrollWithPage) {
      el.style.transform = rail.style.top = rail.style.height = ''
      return
    }
    const rect = rail.parentElement!.getBoundingClientRect()
    layout.top = rect.top + window.scrollY
    layout.left = rect.left + window.scrollX
    layout.stickyTop = parseFloat(getComputedStyle(el).top) || 0
    layout.height = el.offsetHeight
    layout.rail = undefined
    place()
  }, [scrollWithPage, size, pageReflow])

  useFrame(place)

  // The browser moves the canvas with the page until the next frame puts it back: without frames it scrolls off screen.
  // SmoothScrollbar asks for them, also when it's disabled. A page can be without one
  useEffect(() => {
    if (!scrollWithPage) return
    const onScroll = () => invalidate()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [scrollWithPage, invalidate])

  // the rail moves in the next frame, together with the meshes
  useEffect(() => (scrollWithPage ? onHoldChange(() => invalidate()) : undefined), [scrollWithPage, invalidate])

  // R3F maps client coordinates to a canvas that starts at the top of the window
  useEffect(() => {
    if (!overscan || eventPrefix !== 'client') return
    const { compute } = get().events
    setEvents({
      compute: (event: any, state: any) => {
        const { width, height } = state.size
        const top = (height * overscan) / (1 + 2 * overscan)
        state.pointer.set((event.clientX / width) * 2 - 1, -((event.clientY + top) / height) * 2 + 1)
        state.raycaster.setFromCamera(state.pointer, state.camera)
      },
    })
    return () => setEvents({ compute })
  }, [overscan, eventPrefix])

  return null
}
