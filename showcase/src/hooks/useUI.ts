import { create } from 'zustand'
import { invalidate } from '../canvas/invalidate'

// App-wide UI switches
type UI = {
  enhanced: boolean // WebGL + smooth scroll, or plain HTML
  proxies: boolean // outline the DOM proxies the canvas tracks
  grid: boolean // 12 column overlay
  menu: boolean // chapter menu on small screens
  introDone: boolean // loader finished
  pinned: boolean // a sticky stage or a page transition holds the canvas still
  post: PostEffect
  postAmount: number
  set: (partial: Partial<UI>) => void
}

export type PostEffect = 'none' | 'halftone' | 'dither' | 'pixel'

export const useUI = create<UI>((set) => ({
  enhanced: true,
  proxies: false,
  grid: false,
  menu: false,
  introDone: false,
  pinned: false,
  post: 'none',
  postAmount: 0.6,
  set: (partial) => set(partial),
}))

// Any of these can change what the canvas shows, and with frameloop="demand" nothing draws unless something asks.
// React has committed the change by the time this frame runs.
useUI.subscribe(() => invalidate())

const pins = new Set<unknown>()
/** Hold the canvas still on screen while `owner` needs it, see `scrollWithPage` in Canvas.tsx */
export function pin(owner: unknown, on: boolean) {
  if (pins.has(owner) === on) return
  if (on) pins.add(owner)
  else pins.delete(owner)
  if (useUI.getState().pinned !== pins.size > 0) useUI.setState({ pinned: pins.size > 0 })
}
