'use client'
import '@14islands/r3f-scroll-rig/css'
import { useEffect, useState } from 'react'
import type { RootState } from '@react-three/fiber'
import { GlobalCanvas, SmoothScrollbar, useScrollRig } from '@14islands/r3f-scroll-rig'

/** True when meshes can take the place of elements. False without WebGL and with reduced motion */
export function useWebGL() {
  const { isCanvasAvailable, hasSmoothScrollbar } = useScrollRig()
  return isCanvasAvailable && hasSmoothScrollbar
}

// Phones take WebGL away from pages in the background. Show the HTML version until it's back
function handleContextLoss({ gl, invalidate }: RootState) {
  const { classList } = document.documentElement
  gl.domElement.addEventListener('webglcontextlost', () => classList.add('js-global-canvas-error'))
  gl.domElement.addEventListener('webglcontextrestored', () => {
    classList.remove('js-global-canvas-error')
    invalidate() // or the canvas stays empty until the next scroll
  })
}

/**
 * The one canvas of the site, and the smooth scroll. Render it once, above the routes, so it survives navigation.
 *
 * `page` is a ref on the element that wraps the page. The canvas lies behind it and lets the pointer through: R3F listens
 * on the wrapper, so meshes get pointer events and links keep working.
 */
export function SiteCanvas({ page }: { page: { current: HTMLElement } }) {
  // Unknown on the server. Decide once, before the canvas mounts: changing `scrollWithPage` while scrolling blinks
  const [device, setDevice] = useState<{ touch: boolean; reducedMotion: boolean }>()
  useEffect(() => {
    setDevice({
      touch: matchMedia('(hover: none) and (pointer: coarse)').matches,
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
        // The browser scrolls touch pages without waiting for JavaScript: the canvas has to travel with the page
        scrollWithPage={device.touch}
        overscan={device.touch ? 0.25 : 0}
        dpr={[1, device.touch ? 1.5 : 2]}
        eventSource={page}
        eventPrefix="client"
        onCreated={handleContextLoss}
        style={{ zIndex: 0, pointerEvents: 'none' }}
      />
      <SmoothScrollbar enabled={!device.reducedMotion} />
    </>
  )
}
