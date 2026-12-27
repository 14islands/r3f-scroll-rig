import { useEffect, type RefObject } from 'react'
import { useStickyScene, useTracker } from '@14islands/r3f-scroll-rig'

import { world } from './world'

// These have nothing to draw. They follow an element and tell the simulation about it.

const NEAR = { rootMargin: '100%' } // know where things are before they come into view

/** An <img> that's filled with sand */
export function PhotoPlace({ track, station }: { track: RefObject<HTMLImageElement | null>; station: number }) {
  const tracker = useTracker(track as RefObject<HTMLElement>, NEAR)
  const ready = tracker.rect.width > 0

  useEffect(() => {
    if (!ready || !track.current) return
    const photo = { station, image: track.current, tracker }
    world.photos.add(photo)
    world.changed()
    return () => {
      world.photos.delete(photo)
      world.changed()
    }
    // everything in a tracker except its rect is updated in place
  }, [ready, station, track, tracker.rect])
  return null
}

/** Sand falls through this element and goes on below it */
export function FlowPlace({ track, station }: { track: RefObject<HTMLElement | null>; station: number }) {
  const tracker = useTracker(track as RefObject<HTMLElement>, NEAR)
  useEffect(() => {
    const zone = { station, mode: 'flow' as const, tracker }
    world.zones.add(zone)
    return () => void world.zones.delete(zone)
  }, [station, tracker.rect])
  return null
}

/** The window is a closed box while this sticky element is pinned, and scrolling turns gravity */
export function BoxPlace({ track, station }: { track: RefObject<HTMLElement | null>; station: number }) {
  const { area, scrollState } = useStickyScene(track as RefObject<HTMLElement>)
  useEffect(() => {
    const zone = { station, mode: 'box' as const, tracker: area, pinned: () => scrollState.pinned }
    world.zones.add(zone)
    return () => void world.zones.delete(zone)
  }, [station, area.rect])
  return null
}
