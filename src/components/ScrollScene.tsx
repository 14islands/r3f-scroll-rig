import React, { useState, useRef, MutableRefObject, ReactNode } from 'react'
import { Scene, Group } from 'three'
import { useFrame, createPortal, useThree } from '@react-three/fiber'

import { useLayoutEffect } from '../hooks/useIsomorphicLayoutEffect'
import { config } from '../config'
import { useCanvasStore } from '../store'
import { useScrollRig } from '../hooks/useScrollRig'
import { DebugMesh } from './DebugMesh'
import { NO_ELEMENT, useTracker } from '../hooks/useTracker'
import type { ScrollState, Tracker } from '../hooks/useTrackerTypes'

export interface ScrollSceneChildProps {
  track: MutableRefObject<HTMLElement>
  margin: number
  priority: number
  scale: vec3
  scrollState: ScrollState
  inViewport: boolean
  scene: Scene
}

interface IScrollScene {
  track: MutableRefObject<HTMLElement>
  /** follow this instead of `track`, for instance the result of useStickyScene() */
  tracker?: Tracker
  children: (state: ScrollSceneChildProps) => ReactNode
  margin?: number
  inViewportMargin?: string
  inViewportThreshold?: number
  visible?: boolean
  hideOffscreen?: boolean
  scissor?: boolean
  debug?: boolean
  as?: string
  priority?: number
  scene?: Scene
  // anything else is passed through to the children
  [key: string]: any
}

/**
 * Generic THREE.js Scene that tracks the dimensions and position of a DOM element while scrolling
 * Scene is positioned and scaled exactly above DOM element
 *
 * @author david@14islands.com
 */
function ScrollScene({
  track,
  tracker,
  children,
  margin = 0, // Margin outside scissor to avoid clipping vertex displacement (px)
  inViewportMargin,
  inViewportThreshold,
  visible = true,
  hideOffscreen = true,
  scissor = false,
  debug = false,
  as = 'scene',
  priority = config.PRIORITY_SCISSORS,
  scene,
  ...props
}: IScrollScene) {
  const globalScene = useThree((s) => s.scene)
  const invalidate = useThree((s) => s.invalidate)
  const contentRef = useRef<Group>(undefined)
  const [portalScene] = useState<Scene | null>(scene || (scissor ? new Scene() : null))
  const { requestRender, renderScissor } = useScrollRig()
  const globalRender = useCanvasStore((state) => state.globalRender)

  const own = useTracker(tracker ? NO_ELEMENT : track, {
    // with overscan the canvas shows more than the viewport: draw what's there
    rootMargin: inViewportMargin ?? `${config.overscan * 100}%`,
    threshold: inViewportThreshold,
  })
  const { bounds, scale, position, scrollState, inViewport, rect } = tracker || own

  // Hide content when outside of viewport if `hideOffscreen` or set to `visible` prop
  useLayoutEffect(() => {
    if (!contentRef.current) return
    const isVisible = hideOffscreen ? inViewport && visible : visible
    if (contentRef.current.visible === isVisible) return
    contentRef.current.visible = isVisible
    // visibility can change without a scroll (layout shift, resize, jump): ask for a frame
    invalidate()
  }, [inViewport, hideOffscreen, visible])

  // Move content into place when the tracker re-measured (resize, reflow) or visibility changed.
  // These updates happen outside of scrolling, so also ask for a frame.
  useLayoutEffect(() => {
    if (!contentRef.current) return
    contentRef.current.position.y = position.y
    contentRef.current.position.x = position.x
    invalidate()
  }, [rect, scale, inViewport])

  // RENDER FRAME
  useFrame(
    ({ gl, camera }) => {
      if (!contentRef.current) return

      if (contentRef.current.visible) {
        // move content
        contentRef.current.position.y = position.y
        contentRef.current.position.x = position.x

        if (scissor) {
          renderScissor({
            gl,
            scene: portalScene,
            camera,
            left: bounds.left - margin,
            top: bounds.positiveYUpBottom - margin,
            width: bounds.width + margin * 2,
            height: bounds.height + margin * 2,
          })
        } else {
          requestRender()
        }
      }
    },
    globalRender ? priority : undefined
  )

  const InlineElement: any = as
  const content = (
    <InlineElement ref={contentRef}>
      {(!children || debug) && scale && <DebugMesh scale={scale} />}
      {children &&
        scale &&
        children({
          // inherited props
          track,
          margin,
          scene: portalScene || globalScene,
          // new props from tracker
          scale,
          scrollState,
          inViewport,
          // useFrame priority of the parent (in case children need to run after). Without the global render the
          // parent runs at 0: children at a higher priority would update after the app's own render pass
          priority: globalRender ? priority : 0,
          // tunnel the rest
          ...props,
        })}
    </InlineElement>
  )

  // render in portal if requested
  return portalScene ? createPortal(content, portalScene) : content
}

export { ScrollScene }
