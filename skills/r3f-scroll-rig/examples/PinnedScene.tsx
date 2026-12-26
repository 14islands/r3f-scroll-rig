'use client'
import { useRef, type ComponentType, type ReactNode } from 'react'
import { ScrollScene, UseCanvas, ViewportScrollScene, useStickyScene } from '@14islands/r3f-scroll-rig'
import type { StickyTracker } from '@14islands/r3f-scroll-rig'

import { useWebGL } from './SiteCanvas'

export type PinnedSceneProps = {
  width: number // the pinned element in world units
  height: number
  scrollState: StickyTracker['scrollState'] // `pinned`: 0 when it sticks, 1 when it lets go. Read it in useFrame
}

/**
 * A section that stays on screen while the page scrolls `length` past it, with a 3D scene in it.
 *
 * CSS pins the DOM (`position: sticky`), and useStickyScene() keeps the scene on it. On phones it also has the browser
 * hold the canvas while the element sticks.
 *
 * `ownCamera` draws the scene with a camera of its own. Take it for lit models: the lights stay with the scene. Without
 * it, the scene is part of the global one. Lights inside of it move with the page then, and change direction.
 */
export function PinnedScene({
  scene,
  length = '200vh',
  ownCamera = false,
  children,
}: {
  scene: ComponentType<PinnedSceneProps> // defined outside of the component that renders this
  length?: string
  ownCamera?: boolean
  children?: ReactNode
}) {
  const pinned = useRef<HTMLDivElement>(null!)
  const webgl = useWebGL()

  return (
    // Any `overflow` but `visible` and `clip` on a parent turns sticky off
    <section style={{ height: `calc(100vh + ${length})` }}>
      <div ref={pinned} style={{ position: 'sticky', top: 0, height: '100vh' }}>
        {children}
      </div>
      {webgl && (
        <UseCanvas>
          <PinnedContent track={pinned} scene={scene} ownCamera={ownCamera} />
        </UseCanvas>
      )}
    </section>
  )
}

function PinnedContent({
  track,
  scene: Scene,
  ownCamera,
}: {
  track: { current: HTMLElement }
  scene: ComponentType<PinnedSceneProps>
  ownCamera: boolean
}) {
  const sticky = useStickyScene(track)
  const content = ({ scale }: { scale: { x: number; y: number } }) => (
    <Scene width={scale.x} height={scale.y} scrollState={sticky.scrollState} />
  )
  return ownCamera ? (
    <ViewportScrollScene track={track} tracker={sticky} hud camera={{ fov: 20 }}>
      {content}
    </ViewportScrollScene>
  ) : (
    <ScrollScene track={track} tracker={sticky}>
      {content}
    </ScrollScene>
  )
}
