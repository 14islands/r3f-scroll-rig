import { useEffect, useRef, useCallback, forwardRef, useImperativeHandle } from 'react'
import Lenis, { ScrollCallback, VirtualScrollCallback } from 'lenis'

import { useLayoutEffect } from '../hooks/useIsomorphicLayoutEffect'
import { useCanvasStore } from '../store'
import { config as globalConfig } from '../config'
import { addGlobalScrollbar, GlobalScrollbar, shareControl, shareEnabled } from './globalScrollbar'
import { ISmoothScrollbar, ScrollToTarget, ScrollToConfig } from './SmoothScrollbarTypes'

const POINTER_EVENTS_ENABLE_VELOCITY = 1
const POINTER_EVENTS_DISABLE_VELOCITY = 1.5

// An external frameloop (R3F with frameloop="demand") stops calling us while idle.
// If more time than this passed since the last call, treat the call as the first frame of a new run.
const IDLE_GAP_MS = 100
const FRAME_MS = 1000 / 60

const SmoothScrollbarImpl = (
  {
    children,
    enabled = true,
    locked = false,
    scrollRestoration = 'auto',
    disablePointerOnScroll = true,
    horizontal = false,
    scrollInContainer = false,
    updateGlobalState = true,
    onScroll,
    config = {},
    invalidate = () => {},
    addEffect,
  }: ISmoothScrollbar,
  ref: any
) => {
  const lenis = useRef<Lenis>(undefined)
  const preventPointer = useRef(false)
  const rafInProgress = useRef(false)
  const globalScrollbar = useRef<GlobalScrollbar>({ enabled }).current
  const globalScrollState = useCanvasStore((s) => s.scroll)

  // Expose lenis imperative API
  useImperativeHandle(ref, () => ({
    start: () => lenis.current?.start(),
    stop: () => lenis.current?.stop(),
    on: (event: 'scroll' | 'virtual-scroll', cb: ScrollCallback | VirtualScrollCallback) =>
      // @ts-ignore
      lenis.current?.on(event, cb),
    scrollTo: (target: ScrollToTarget, options?: ScrollToConfig) => {
      lenis.current?.scrollTo(target, options)
      invalidate() // start the frameloop in case it's idle
    },
    raf: (time: number) => lenis.current?.raf(time),
    __lenis: lenis.current,
  }))

  // disable pointer events while scrolling to avoid slow event handlers
  const preventPointerEvents = useCallback(
    (prevent: boolean) => {
      if (!disablePointerOnScroll) return
      if (preventPointer.current !== prevent) {
        preventPointer.current = prevent
        document.documentElement.style.pointerEvents = prevent ? 'none' : 'auto'
      }
    },
    [disablePointerOnScroll, preventPointer]
  )

  // apply chosen scroll restoration
  useLayoutEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = scrollRestoration
    }
  }, [])

  // Take part in the global state for as long as this component is mounted
  useLayoutEffect(() => {
    if (updateGlobalState) return addGlobalScrollbar(globalScrollbar)
  }, [updateGlobalState])

  // INIT LENIS
  useLayoutEffect(() => {
    // Set up scroll containers - allows scrolling without resizing window on iOS/mobile
    const html = document.documentElement
    const wrapper = document.body
    const content = document.body.firstElementChild as HTMLElement

    html.classList.toggle('ScrollRig-scrollHtml', scrollInContainer)
    wrapper.classList.toggle('ScrollRig-scrollWrapper', scrollInContainer)

    const instance = new Lenis({
      orientation: horizontal ? 'horizontal' : 'vertical',
      // Listen on window: disablePointerOnScroll sets pointer-events:none on <html>, after which
      // wheel events no longer reach the body wrapper and scrolling stops after the first event
      ...(scrollInContainer ? { eventsTarget: window } : {}),
      ...config,
      // don't mutate the `config` prop: callers often pass a shared object
      ...(scrollInContainer ? { wrapper, content } : {}),
      // override and disable all smooth settings if scrollbar is disabled
      ...(!enabled ? { smoothWheel: false, syncTouch: false } : {}),
    })
    lenis.current = instance
    return () => instance.destroy()
  }, [enabled])

  // DRIVE LENIS
  // Separate from the Lenis instance: the canvas can mount, fail or unmount while the scrollbar stays
  useLayoutEffect(() => {
    const instance = lenis.current
    if (!instance) return

    // let r3f drive the frameloop
    if (addEffect) {
      // ScrollbarFrameloop requests the next frame while this instance smooth scrolls
      globalConfig.smoothScrollbars.add(instance)
      let lastTime = 0
      let animating = instance.isScrolling === 'smooth' // Lenis was still animating after the previous frame
      const removeLenisEffect = addEffect((time: number) => {
        // Lenis derives its frame delta from the previous raf() call. After the loop was idle
        // that delta is the whole idle time, and the first frame would jump straight to the target.
        // Advance one 60Hz frame instead (same as Lenis does for its own autoRaf loop).
        // A long gap while Lenis was animating is a slow frame, not idle time: keep the real delta,
        // or a device that renders slower than 10fps would scroll at a fraction of the speed.
        if (time - lastTime > IDLE_GAP_MS && !animating) instance.time = time - FRAME_MS
        lastTime = time
        rafInProgress.current = true
        try {
          instance.raf(time)
        } finally {
          rafInProgress.current = false
          animating = instance.isScrolling === 'smooth'
        }
      })
      if (animating) invalidate() // go on with a scroll that started in the other loop
      return () => {
        removeLenisEffect()
        globalConfig.smoothScrollbars.delete(instance)
      }
    }

    // manual animation frame
    // TODO use framer motion / popmotion render loop?
    let _raf: number
    function raf(time: number) {
      instance?.raf(time)
      _raf = requestAnimationFrame(raf)
    }
    _raf = requestAnimationFrame(raf)
    return () => cancelAnimationFrame(_raf)
  }, [enabled, addEffect])

  // BIND TO LENIS SCROLL EVENT
  useLayoutEffect(() => {
    const _lenis = lenis.current
    if (!_lenis) return
    // update global scroll store
    const shareScroll = ({ scroll, limit, velocity, direction, progress }: any) => {
      globalScrollState.scrollDirection = horizontal ? 'horizontal' : 'vertical'
      globalScrollState.y = !horizontal ? scroll : 0
      globalScrollState.x = horizontal ? scroll : 0
      globalScrollState.limit = limit
      globalScrollState.velocity = velocity
      globalScrollState.direction = direction
      globalScrollState.progress = progress || 0 // avoid NaN from Lenis
    }
    const _onScroll = ({ scroll, limit, velocity, direction, progress }: any) => {
      if (updateGlobalState) shareScroll({ scroll, limit, velocity, direction, progress })

      if (Math.abs(velocity) > POINTER_EVENTS_DISABLE_VELOCITY) {
        preventPointerEvents(true)
      }
      if (Math.abs(velocity) < POINTER_EVENTS_ENABLE_VELOCITY) {
        preventPointerEvents(false)
      }

      onScroll && onScroll({ scroll, limit, velocity, direction, progress })

      // demand a R3F frame on scroll
      // Scroll events from our own raf() are already inside the R3F frame being rendered;
      // ScrollbarFrameloop requests the next one if Lenis is still animating.
      if (!rafInProgress.current) invalidate()
    }

    _lenis.on('scroll', _onScroll)

    // update global state
    if (updateGlobalState) {
      // expose global scrollTo and onScroll function to subscribe to scroll events
      globalScrollbar.control = {
        __lenis: _lenis,
        scrollTo: (...args) => {
          _lenis.scrollTo(...args)
          invalidate() // start the frameloop in case it's idle
        },
        onScroll: (cb: ScrollCallback) => {
          _lenis.on('scroll', cb)
          // send current scroll to the new subscriber only
          // (lenis.emit() would call every listener again: N subscribers = N² calls on mount)
          cb(_lenis)
          return () => _lenis.off('scroll', cb)
        },
      }
      globalScrollbar.shareScroll = () => shareScroll(_lenis)
      shareControl()

      // Set current scroll position on load in case reloaded further down
      useCanvasStore.getState().scroll.y = window.scrollY
      useCanvasStore.getState().scroll.x = window.scrollX
    }

    // fire our internal scroll callback to update globalState
    // @ts-ignore
    _lenis.emit()
    return () => {
      _lenis.off('scroll', _onScroll)
      if (updateGlobalState) {
        globalScrollbar.control = undefined
        shareControl()
      }
    }
  }, [enabled, updateGlobalState])

  // Interaction events - invalidate R3F loop and enable pointer events
  useLayoutEffect(() => {
    const invalidateOnWheelEvent = () => invalidate()
    const onPointerInteraction = () => preventPointerEvents(false)
    window.addEventListener('pointermove', onPointerInteraction)
    window.addEventListener('pointerdown', onPointerInteraction)
    window.addEventListener('wheel', invalidateOnWheelEvent)
    return () => {
      window.removeEventListener('pointermove', onPointerInteraction)
      window.removeEventListener('pointerdown', onPointerInteraction)
      window.removeEventListener('wheel', invalidateOnWheelEvent)
    }
  }, [])

  // Mark as enabled in global state
  useEffect(() => {
    if (!updateGlobalState) return
    globalScrollbar.enabled = enabled
    shareEnabled()
    return shareEnabled
  }, [enabled, updateGlobalState])

  useEffect(() => {
    locked ? lenis.current?.stop() : lenis.current?.start()
  }, [locked])

  {
    /* Use function child so we can spread props
    - for instance disable pointer events while scrolling */
  }
  return children ? children({}) : null
}

export const SmoothScrollbar = forwardRef<any, ISmoothScrollbar>(SmoothScrollbarImpl)
