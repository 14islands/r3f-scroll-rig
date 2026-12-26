import React, { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Group } from 'three'
// @ts-ignore
import lerp from '@14islands/lerp'

import { ScrollScene, useStickyScene } from '@14islands/r3f-scroll-rig'

// Moves the content from the center of the area to where the browser put the sticky element
const StickyChild = ({ children, sticky, priority, stickyLerp = 1.0 }: any) => {
  const group = useRef<Group>(null!)
  const { position, scrollState, area } = sticky

  useFrame((_, delta) => {
    if (!scrollState.inViewport) return
    group.current.position.x = position.x - area.position.x
    group.current.position.y = lerp(group.current.position.y, position.y - area.position.y, stickyLerp, delta)
  }, priority) // must happen after ScrollScene's useFrame to be buttery

  return <group ref={group}>{children}</group>
}

/**
 * A ScrollScene for a `position: sticky` element. The mesh stops where the element does, `scrollState.pinned` goes from
 * 0 when it sticks to 1 when it lets go, and a canvas with `scrollWithPage` is held still in between.
 */
export const StickyScrollScene = ({
  children,
  track,
  stickyLerp,
  fillViewport,
  hold,
  inViewportMargin,
  inViewportThreshold,
  ...props
}: any) => {
  const sticky = useStickyScene(track, {
    hold,
    fillViewport,
    rootMargin: inViewportMargin,
    threshold: inViewportThreshold,
  })
  const { scale } = sticky

  return (
    // follows the parent of the sticky element: `scrollState.progress` is the progress of the whole area
    <ScrollScene track={sticky.area.track} tracker={sticky.area} {...props}>
      {({ scale: parentScale, ...sceneProps }: any) => (
        <StickyChild sticky={sticky} stickyLerp={stickyLerp} {...sceneProps}>
          {children({ scale, parentScale, ...sceneProps })}
        </StickyChild>
      )}
    </ScrollScene>
  )
}
