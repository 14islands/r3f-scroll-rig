import { useEffect, useLayoutEffect } from 'react'
import { usePageTransition } from '@14islands/react-page-transitions'
import { useScrollbar } from '@14islands/r3f-scroll-rig'

import { invalidate } from '../canvas/invalidate'
import { onFrame, setBackground, stage, themes, transition, type Theme } from '../canvas/stage'
import { tween, easeInOutExpo, easeInOutCubic } from '../canvas/tween'
import { themeOf } from '../data/chapters'
import { holdCanvas } from '../canvas/hold'
import { navigation, savedScroll, useRoute } from '../router/router'

// Durations shared with <PageTransitions timeout> in App.tsx
export const TIMEOUT = { exit: 900, enter: 1400, appear: 1200 }

function setTheme(theme: Theme) {
  document.body.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#' + themes[theme].bg.getHexString())
}

const current = { kind: 'curtain' as 'curtain' | 'hero', timer: 0 }

/** The meshes of the old page leave the canvas a frame or two after its DOM is gone: keep them invisible until then */
function fadeIn() {
  if (stage.pageOpacity === 1) return
  let drawn = 0
  const stop = onFrame(() => {
    if (++drawn < 3) return invalidate()
    stop()
    tween(stage, 'pageOpacity', 1, { duration: 0.3 })
  })
  invalidate()
}

/**
 * Drives the canvas half of every page transition from the transition state of the two pages.
 *
 * Two kinds:
 * - curtain (default): twelve columns rise over the canvas in the colour of the next page, the theme switches
 *   underneath, the scroll position resets while it's covered, and the columns keep rising to uncover the new page.
 * - hero (links that set `{ hero: chapterPath }`): no curtain. The chapter image stays on screen and flies to its
 *   slot on the next page (ChapterImage.tsx), every other mesh fades out.
 *
 * Lenis is stopped for the whole transition so a wheel event can't scroll the page that's leaving.
 */
export function TransitionController() {
  const { transitionStateFrom, transitionStateTo, data, to } = usePageTransition()
  const { __lenis } = useScrollbar()
  const route = useRoute()

  // the landing page sets the theme before the first paint
  useLayoutEffect(() => {
    const theme = themeOf(route)
    setTheme(theme)
    setBackground(theme)
  }, [])

  // leaving
  useEffect(() => {
    if (transitionStateFrom !== 'exit') return
    __lenis?.stop()
    transition.active = true
    holdCanvas('transition', true)
    const next = themeOf(to ?? '/')
    window.clearTimeout(current.timer)

    if (data?.hero) {
      current.kind = 'hero'
      tween(stage, 'pageOpacity', 0, { duration: 0.5, ease: easeInOutCubic })
    } else {
      current.kind = 'curtain'
      stage.curtain = 0
      stage.curtainColor.copy(themes[next].bg)
      tween(stage, 'curtain', 1, { duration: TIMEOUT.exit / 1000 - 0.05, ease: easeInOutExpo })
      // the DOM chrome above the canvas changes colour while the curtain passes under it
      current.timer = window.setTimeout(() => setTheme(next), TIMEOUT.exit * 0.45)
    }
  }, [transitionStateFrom])

  // arriving
  useLayoutEffect(() => {
    if (transitionStateTo === 'enter') {
      const theme = themeOf(to ?? '/')
      setTheme(theme)

      // a new page starts at the top, back/forward restores where it was left
      const y = navigation.isPop ? (savedScroll[to ?? '/'] ?? 0) : 0
      if (__lenis) {
        __lenis.resize()
        __lenis.scrollTo(y, { immediate: true, force: true })
      }
      window.scrollTo(0, y)

      if (current.kind === 'curtain') {
        // covered: switch instantly, then uncover
        setBackground(theme)
        tween(stage, 'curtain', 2, {
          duration: 1.25,
          delay: 0.08,
          ease: easeInOutExpo,
          onComplete: () => (stage.curtain = 0),
        })
      } else {
        setBackground(theme, 1.1)
      }
      fadeIn()
    }
    if (transitionStateTo === 'entered' || transitionStateTo === 'appeared') {
      __lenis?.start()
      transition.active = false
      holdCanvas('transition', false)
    }
  }, [transitionStateTo])

  return null
}
