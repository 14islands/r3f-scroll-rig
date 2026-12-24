import { create } from 'zustand'
import { invalidate } from '../canvas/invalidate'

// App-wide UI switches
type UI = {
  enhanced: boolean // WebGL + smooth scroll, or plain HTML
  proxies: boolean // outline the DOM proxies the canvas tracks
  grid: boolean // 12 column overlay
  menu: boolean // chapter menu on small screens
  introDone: boolean // loader finished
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
  post: 'none',
  postAmount: 0.6,
  set: (partial) => set(partial),
}))

// Any of these can change what the canvas shows, and with frameloop="demand" nothing draws unless something asks.
// React has committed the change by the time this frame runs.
useUI.subscribe(() => invalidate())
