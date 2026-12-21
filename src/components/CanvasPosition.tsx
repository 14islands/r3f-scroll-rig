import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'

import { useLayoutEffect } from '../hooks/useIsomorphicLayoutEffect'
import { useCanvasStore } from '../store'
import { config } from '../config'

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
 */
export const CanvasPosition = ({ element, scrollWithPage, overscan, eventPrefix }: ICanvasPosition) => {
  const size = useThree((s) => s.size)
  const get = useThree((s) => s.get)
  const setEvents = useThree((s) => s.setEvents)
  const pageReflow = useCanvasStore((state) => state.pageReflow)
  // where the clipping parent starts on the page (0, 0 unless the body has a margin)
  const offset = useRef({ left: 0, top: 0 }).current

  const place = () => {
    const el = element()
    if (!el || !scrollWithPage) return
    // the scroll position the trackers used in this frame
    const { scroll, hasSmoothScrollbar } = useCanvasStore.getState()
    const y = hasSmoothScrollbar ? scroll.y : window.scrollY
    const x = hasSmoothScrollbar ? scroll.x : window.scrollX
    el.style.transform = `translate3d(${x - offset.left}px, ${y - offset.top}px, 0)`
  }

  useLayoutEffect(() => {
    const el = element()
    if (!el) return
    if (!scrollWithPage) {
      el.style.transform = ''
      return
    }
    const rect = el.parentElement!.getBoundingClientRect()
    offset.top = rect.top + window.scrollY
    offset.left = rect.left + window.scrollX
    place()
  }, [scrollWithPage, size, pageReflow])

  useFrame(place)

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
