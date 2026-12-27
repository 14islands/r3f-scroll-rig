import type { ComponentType } from 'react'
import basic from './basic'
import tunnel from './tunnel'
import persist from './persist'
import viewport from './viewport'
import renderApi from './render-api'
import post from './post'
import tracker from './tracker'
import powerups from './powerups'
import canvas from './canvas'
import transitions from './transitions'
import preloader from './preloader'
import touch from './touch'
import sticky from './sticky'
import skill from './skill'
import scrollbars from './scrollbars'

export const scenarios: Record<string, ComponentType> = {
  basic,
  tunnel,
  persist,
  viewport,
  'render-api': renderApi,
  post,
  tracker,
  powerups,
  canvas,
  transitions,
  preloader,
  touch,
  sticky,
  skill,
  scrollbars,
}
