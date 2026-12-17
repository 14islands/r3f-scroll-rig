import { create } from 'zustand'

// App-wide UI switches
type UI = {
  enhanced: boolean // WebGL + smooth scroll, or plain HTML
  proxies: boolean // outline the DOM proxies the canvas tracks
  grid: boolean // 12 column overlay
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
  introDone: false,
  post: 'none',
  postAmount: 0.6,
  set: (partial) => set(partial),
}))
