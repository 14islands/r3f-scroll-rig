// Canvas-wide state that isn't React state: read every frame by shaders, written by tweens.
import { Color } from 'three'
import { create } from 'zustand'

export const palette = {
  paper: new Color('#edebe6'),
  ink: new Color('#141413'),
  accent: new Color('#e4462c'),
}

export const stage = {
  // 0 = paper background, 1 = ink background
  dark: 0,
  // page transition curtain: 0 open, 1 closed, 2 open again (the curtain keeps travelling up)
  curtain: 0,
  curtainDark: 0, // color of the curtain: the background of the page it reveals
  // opacity multiplier for the scroll scenes of the current page (contextual transitions fade them)
  pageOpacity: 1,
}

// Reactive bits for DOM chrome
type Stats = { calls: number; triangles: number; programs: number; textures: number }
export const useStats = create<Stats>(() => ({ calls: 0, triangles: 0, programs: 0, textures: 0 }))

// Rendered frames, for the HUD. Listeners run after each frame the canvas draws, outside React.
export const frames = { count: 0, last: 0 }
const frameListeners = new Set<() => void>()
export function onFrame(listener: () => void) {
  frameListeners.add(listener)
  return () => void frameListeners.delete(listener)
}
export function emitFrame() {
  frames.count++
  frames.last = performance.now()
  frameListeners.forEach((listener) => listener())
}
