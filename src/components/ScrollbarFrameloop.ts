import { useFrame } from '@react-three/fiber'

import { config } from '../config'

/**
 * Keeps the R3F frameloop running while a SmoothScrollbar is animating a smooth scroll.
 *
 * Lenis is advanced from an R3F global effect (`addEffect`), which runs before `useFrame`.
 * Since @react-three/fiber 8.17, `invalidate()` called there only requests the frame that is
 * about to render, so with frameloop="demand" Lenis would stop after one step.
 * Calling `invalidate()` from `useFrame` requests the next frame in both old and new versions.
 */
export const ScrollbarFrameloop = () => {
  useFrame(({ invalidate }) => {
    for (const scrollbar of config.smoothScrollbars) {
      if (scrollbar.isScrolling === 'smooth') {
        invalidate()
        return
      }
    }
  })
  return null
}
