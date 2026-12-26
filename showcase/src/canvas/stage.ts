// Canvas-wide state that isn't React state: read every frame by shaders, written by tweens.
import { Color } from 'three'
import { create } from 'zustand'

import { easeInOutCubic, tween } from './tween'

export const palette = {
  paper: new Color('#edebe6'),
  ink: new Color('#141413'),
  accent: new Color('#e4462c'),
}

export type Theme = 'light' | 'dark' | 'red'
/** Page background and text color per theme. The same values as [data-theme] in global.css. */
export const themes: Record<Theme, { bg: Color; fg: Color; accent: Color }> = {
  light: { bg: palette.paper, fg: palette.ink, accent: palette.accent },
  dark: { bg: palette.ink, fg: palette.paper, accent: palette.accent },
  red: { bg: palette.accent, fg: palette.ink, accent: palette.paper },
}

/** Colors of a word solid per theme: the first word, the second word, and the tops of the slices */
export const wordTones: Record<Theme, { front: Color; side: Color; cap: Color }> = {
  light: { front: palette.ink, side: palette.accent, cap: new Color('#cbc6bb') },
  dark: { front: palette.paper, side: palette.accent, cap: new Color('#565450') },
  red: { front: palette.ink, side: palette.paper, cap: new Color('#a83220') },
}

export const stage = {
  // the clear color of the canvas: the background of every page
  bg: new Color().copy(palette.paper),
  // page transition curtain: 0 open, 1 closed, 2 open again (the curtain keeps travelling up)
  curtain: 0,
  curtainColor: new Color().copy(palette.paper), // the background of the page it reveals
  // opacity multiplier for the scroll scenes of the current page (contextual transitions fade them)
  pageOpacity: 1,
}

// a page transition is running: Lenis is stopped and its scroll position can be out of date
export const transition = { active: false }

const fade = { t: 1, from: new Color(), to: new Color() }
/** Change the page background, at once or over `duration` seconds */
export function setBackground(theme: Theme, duration = 0) {
  if (!duration) return void stage.bg.copy(themes[theme].bg)
  fade.from.copy(stage.bg)
  fade.to.copy(themes[theme].bg)
  fade.t = 0
  tween(fade, 't', 1, {
    duration,
    ease: easeInOutCubic,
    onUpdate: () => stage.bg.lerpColors(fade.from, fade.to, fade.t),
  })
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
