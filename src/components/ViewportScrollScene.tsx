import React, { useEffect, useState, useCallback, MutableRefObject, ReactNode } from 'react'
import { Scene, Vector3 } from 'three'
import { useFrame, createPortal, useThree } from '@react-three/fiber'

import { useLayoutEffect } from '../hooks/useIsomorphicLayoutEffect'
import { config } from '../config'
import { useScrollRig } from '../hooks/useScrollRig'
import { DebugMesh } from './DebugMesh'
import { NO_ELEMENT, useTracker } from '../hooks/useTracker'
import type { StickyTracker, Tracker } from '../hooks/useTrackerTypes'
import { PerspectiveCamera } from './PerspectiveCamera'
import { OrthographicCamera } from './OrthographicCamera'
import type { ScrollState } from '../hooks/useTrackerTypes'

interface IViewportScrollScene {
  track: MutableRefObject<HTMLElement>
  /** follow this instead of `track`, for instance the result of useStickyScene() */
  tracker?: Tracker
  children: (state: ViewportScrollSceneChildProps) => ReactNode
  margin?: number
  inViewportMargin?: string
  inViewportThreshold?: number
  visible?: boolean
  hideOffscreen?: boolean
  debug?: boolean
  orthographic?: boolean
  priority?: number
  hud?: boolean // clear depth to render on top
  camera?: any
  // anything else is passed through to the children
  [key: string]: any
}

export interface ViewportScrollSceneChildProps {
  track: MutableRefObject<HTMLElement>
  margin: number
  priority: number
  scale: vec3
  scrollState: ScrollState
  inViewport: boolean
}

/**
 * Generic THREE.js Scene that tracks the dimensions and position of a DOM element while scrolling
 * Scene is rendered into a GL viewport matching the DOM position for better performance
 *
 * Adapted to @react-three/fiber from https://threejsfundamentals.org/threejs/lessons/threejs-multiple-scenes.html
 * @author david@14islands.com
 */
const Viewport = ({
  track,
  children,
  margin = 0, // Margin outside viewport to avoid clipping vertex displacement (px)
  visible = true,
  hideOffscreen = true,
  debug = false,
  orthographic = false,
  priority = config.PRIORITY_VIEWPORTS,
  inViewport,
  bounds,
  scale,
  scrollState,
  camera,
  hud,
  position, // pick out in order to not pass down to child (should be safe to spread props on child)
  rect, // pick out in order to not pass down to child (should be safe to spread props on child)
  ...props
}: IViewportScrollScene & Tracker) => {
  const scene = useThree((s) => s.scene)
  const invalidate = useThree((s) => s.invalidate)
  const get = useThree((state) => state.get)
  const set = useThree((state) => state.set)
  const setEvents = useThree((state) => state.setEvents)

  const { renderViewport } = useScrollRig()

  // Hide scene when outside of viewport if `hideOffscreen` or set to `visible` prop
  useLayoutEffect(() => {
    const isVisible = hideOffscreen ? inViewport && visible : visible
    if (scene.visible === isVisible) return
    scene.visible = isVisible
    // visibility can change without a scroll (layout shift, resize, jump): ask for a frame
    invalidate()
  }, [inViewport, hideOffscreen, visible])

  // The tracker re-measured (resize, reflow): bounds changed outside of scrolling, ask for a frame
  useLayoutEffect(() => {
    // R3F 9 only injects the portal's `size` when the parent store changes: a scene mounted or re-measured while the
    // canvas is settled kept its old size (0x0 on mount) and the camera didn't fit the element. Set it on the portal
    // store (its `setSize` would resize the canvas)
    const { size, viewport, camera } = get()
    if (size.width !== bounds.width || size.height !== bounds.height) {
      const next = { ...size, width: bounds.width, height: bounds.height }
      set({ size: next, viewport: { ...viewport, ...viewport.getCurrentViewport(camera, new Vector3(), next) } })
    }
    invalidate()
  }, [rect, scale])

  // From: https://github.com/pmndrs/drei/blob/d22fe0f58fd596c7bfb60a7a543cf6c80da87624/src/web/View.tsx#L80
  useEffect(() => {
    // Connect the event layer to the tracking element
    const old = get().events.connected
    setEvents({ connected: track.current })
    return () => setEvents({ connected: old })
  }, [])

  // RENDER FRAME
  useFrame(({ gl, scene, camera }) => {
    // Render scene to viewport using local camera and limit updates using scissor test
    if (scene.visible) {
      renderViewport({
        gl,
        scene,
        camera,
        left: bounds.left - margin,
        top: bounds.positiveYUpBottom - margin,
        width: bounds.width + margin * 2,
        height: bounds.height + margin * 2,
        clearDepth: !!hud,
      })
    }
  }, priority)

  return (
    <>
      {!orthographic && <PerspectiveCamera manual margin={margin} makeDefault {...camera} />}
      {orthographic && <OrthographicCamera manual margin={margin} makeDefault {...camera} />}
      {(!children || debug) && scale && <DebugMesh scale={scale} />}
      {children &&
        // scene &&
        scale &&
        children({
          // inherited props
          track,
          margin,
          // tracker props
          scale,
          scrollState,
          inViewport,
          // useFrame render priority (in case children need to run after)
          priority,
          // tunnel the rest
          ...props,
        })}
    </>
  )
}

function ViewportScrollScene({
  track,
  tracker,
  margin = 0, // Margin outside viewport to avoid clipping vertex displacement (px)
  inViewportMargin,
  inViewportThreshold,
  priority,
  ...props
}: IViewportScrollScene) {
  const [scene] = useState(() => new Scene())

  const own = useTracker(tracker ? NO_ELEMENT : track, {
    // with overscan the canvas shows more than the viewport: draw what's there
    rootMargin: inViewportMargin ?? `${config.overscan * 100}%`,
    threshold: inViewportThreshold,
  })
  const { bounds, area, ...trackerProps } = (tracker || own) as StickyTracker

  // From: https://github.com/pmndrs/drei/blob/d22fe0f58fd596c7bfb60a7a543cf6c80da87624/src/web/View.tsx#L80
  const compute = useCallback(
    (event: any, state: any) => {
      // limit events to DOM element bounds
      if (track.current && event.target === track.current) {
        const { width, height, left, top } = bounds
        const mWidth = width + margin * 2
        const mHeight = height + margin * 2
        const x = event.clientX - left + margin
        const y = event.clientY - top + margin
        state.pointer.set((x / mWidth) * 2 - 1, -(y / mHeight) * 2 + 1)
        state.raycaster.setFromCamera(state.pointer, state.camera)
      }
    },
    [bounds]
  )

  return (
    bounds &&
    createPortal(
      <Viewport track={track} bounds={bounds} priority={priority} margin={margin} {...props} {...trackerProps} />,
      scene,
      // @ts-ignore
      { events: { compute, priority }, size: { width: bounds.width, height: bounds.height } }
    )
  )
}

export { ViewportScrollScene }
