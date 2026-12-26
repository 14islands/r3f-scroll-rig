import { useEffect, useRef } from 'react'
import { useScrollbar } from '@14islands/r3f-scroll-rig'

/**
 * Runs `cb` on every scroll update: from Lenis through useScrollbar().onScroll when smooth scrolling is on, from the
 * native scroll event otherwise. Also runs once on mount.
 */
export function useScrollTick(cb: () => void) {
  const { onScroll, enabled } = useScrollbar()
  const ref = useRef(cb)
  ref.current = cb
  useEffect(() => {
    const run = () => ref.current()
    run()
    if (enabled) return onScroll(run)
    window.addEventListener('scroll', run, { passive: true })
    window.addEventListener('resize', run)
    return () => {
      window.removeEventListener('scroll', run)
      window.removeEventListener('resize', run)
    }
  }, [enabled, onScroll])
}
