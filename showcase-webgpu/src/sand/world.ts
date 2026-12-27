import type { Tracker } from '@14islands/r3f-scroll-rig'
import { create } from 'zustand'

/**
 * What the page tells the simulation. Components in the canvas put their trackers in here, <Sand> reads them every
 * frame. Kept outside of React: positions change in every frame and nothing has to render again for it.
 */
export type Photo = { station: number; image: HTMLImageElement; tracker: Tracker }
export type Zone = {
  station: number
  mode: 'flow' | 'box'
  tracker: Tracker // the area it plays in
  pinned?: () => number // 0 to 1 while the page scrolls through a sticky section
}

export const world = {
  photos: new Set<Photo>(),
  zones: new Set<Zone>(),
  /** counts up when photos come and go or change size, so the lattices are measured again */
  version: 0,
  changed() {
    world.version++
  },
}

export type Counts = { parked: number; loose: number; held: number }

/** For the readout in the corner and the switches */
export const useSand = create<{
  status: 'loading' | 'running' | 'unavailable' | 'off'
  grains: number
  counts: Counts
  station: number
  awake: boolean
  xray: boolean
}>(() => ({
  status: 'loading',
  grains: 0,
  counts: { parked: 0, loose: 0, held: 0 },
  station: 0,
  awake: true,
  xray: false,
}))
