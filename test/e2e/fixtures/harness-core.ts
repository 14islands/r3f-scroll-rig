// Test harness shared by all fixture pages. No three.js / R3F imports here:
// the scrollbar-only page uses it and must stay free of them.
import { create } from 'zustand'

export const params = new URLSearchParams(location.search)
export const param = (name: string, fallback = '') => params.get(name) ?? fallback
export const num = (name: string, fallback = 0) => (params.has(name) ? Number(params.get(name)) : fallback)
export const bool = (name: string, fallback = false) =>
  params.has(name) ? !['0', 'false', 'no'].includes(params.get(name)!) : fallback

// Pure colors survive sRGB conversion, tone mapping and inversion exactly
export const COLORS = ['#ff0000', '#00ff00', '#0000ff', '#ffff00', '#ff00ff', '#00ffff']
export const invert = (hex: string) => '#' + (0xffffff ^ parseInt(hex.slice(1), 16)).toString(16).padStart(6, '0')

// Runtime controls the tests can flip with `__rig.set({...})`
export const controls = create<Record<string, any>>(() => ({}))
export function useControl<T>(key: string, fallback: T): T {
  return controls((s) => (key in s ? s[key] : fallback))
}

export type LogEntry = { type: string; t: number; frame: number; [key: string]: any }

export const rig = {
  ready: false,
  frame: 0, // R3F frameloop iterations
  lastFrameAt: 0,
  log: [] as LogEntry[],
  counters: {} as Record<string, number>,
  values: {} as Record<string, any>, // anything a scenario wants to expose
  objects: {} as Record<string, any>, // three objects by name
  set: (state: Record<string, any>) => controls.setState(state),
  get: () => controls.getState(),
  lenis: (): any => undefined,
  event(type: string, data: Record<string, any> = {}) {
    rig.log.push({ type, t: performance.now(), frame: rig.frame, ...data })
  },
  count(name: string, by = 1) {
    rig.counters[name] = (rig.counters[name] || 0) + by
  },
  events(type: string) {
    return rig.log.filter((e) => e.type === type)
  },
  isScrolling() {
    return !!rig.lenis()?.isScrolling
  },
  // true when nothing has rendered for `ms` (counted from `since` at the earliest) and Lenis is at rest
  idleFor(ms: number, since = 0) {
    return performance.now() - Math.max(rig.lastFrameAt, since) >= ms && !rig.isScrolling()
  },
}

declare global {
  interface Window {
    __rig: any // same declaration as in helpers.ts (both are in one tsc program)
  }
}
window.__rig = rig as any

window.addEventListener('error', (e) => rig.event('window-error', { message: String(e.message) }))
window.addEventListener('unhandledrejection', (e) => rig.event('unhandled-rejection', { message: String(e.reason) }))
