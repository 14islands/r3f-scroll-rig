'use client'
import '@14islands/r3f-scroll-rig/css'
import { useEffect, useState } from 'react'
import { GlobalCanvas, SmoothScrollbar, useScrollRig } from '@14islands/r3f-scroll-rig'

/** True when meshes can take the place of elements. False without WebGL, also when a phone takes it away for a while */
export function useWebGL() {
  const { isCanvasAvailable, hasSmoothScrollbar } = useScrollRig()
  return isCanvasAvailable && hasSmoothScrollbar
}

/**
 * The one canvas of the site, and the smooth scroll. Render it once, above the routes, so it survives navigation.
 *
 * `page` is a ref on the element that wraps the page. The canvas lies behind it and lets the pointer through: R3F listens
 * on the wrapper, so meshes get pointer events and links keep working.
 */
export function SiteCanvas({ page }: { page: { current: HTMLElement } }) {
  // Unknown on the server
  const [device, setDevice] = useState<{ touch: boolean; reducedMotion: boolean }>()
  useEffect(() => {
    setDevice({
      touch: matchMedia('(pointer: coarse)').matches,
      reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    })
  }, [])
  if (!device) return null

  return (
    <>
      <GlobalCanvas
        // draw when something changes, not 60 times a second
        frameloop="demand"
        // exact colors for photos and flat color. Leave it out for tone mapped 3D scenes
        flat
        // 100px = 1 unit: 3D models and lights behave, nothing flickers from z-fighting
        scaleMultiplier={0.01}
        // The browser scrolls touch pages without waiting for JavaScript: there the canvas has to travel with the page.
        // Leave it out if the canvas only draws things that stand still, like a background
        scrollWithPage="touch"
        // that canvas is 50% taller: fewer pixels on touch
        dpr={[1, device.touch ? 1.5 : 2]}
        eventSource={page}
        eventPrefix="client"
        style={{ zIndex: 0, pointerEvents: 'none' }}
      />
      <SmoothScrollbar enabled={!device.reducedMotion} />
    </>
  )
}
