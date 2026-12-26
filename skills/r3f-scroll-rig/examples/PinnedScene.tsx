'use client'
import { useLayoutEffect, useRef, type ComponentType, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import { UseCanvas, holdCanvas, useScrollRig, useTracker, useWindowSize } from '@14islands/r3f-scroll-rig'
import type { Group } from 'three'

export type PinnedSceneProps = {
  width: number // the pinned element in world units
  height: number
  progress: { readonly current: number } // 0 when it's pinned, 1 when it lets go. Read it in useFrame
}

import { useWebGL } from './SiteCanvas'

/**
 * A section that stays on screen while the page scrolls `length` past it, with a 3D scene in it.
 *
 * CSS pins the DOM (`position: sticky`). The scene follows it, and holdCanvas() tells the browser between which scroll
 * positions a canvas that scrolls with the page has to stand still.
 *
 * The scene moves in and out with the element. Lights inside of it move too, and change direction: for a lit model, put
 * them in a child of GlobalCanvas.
 */
export function PinnedScene({
  scene: Scene,
  length = '200vh',
  children,
}: {
  scene: ComponentType<PinnedSceneProps> // defined outside of the component that renders this
  length?: string
  children?: ReactNode
}) {
  const area = useRef<HTMLElement>(null!)
  const pinned = useRef<HTMLDivElement>(null!)
  const webgl = useWebGL()
  const { reflowCompleted } = useScrollRig()
  const size = useWindowSize()

  // Measure long before the page gets here. `reflowCompleted` changes when content above grows
  useLayoutEffect(() => {
    const start = area.current.getBoundingClientRect().top + window.scrollY
    const end = start + area.current.offsetHeight - pinned.current.offsetHeight
    holdCanvas(area, { start, end })
    return () => holdCanvas(area, false)
  }, [size, reflowCompleted])

  return (
    // Any `overflow` but `visible` and `clip` on a parent turns sticky off
    <section ref={area} style={{ position: 'relative', height: `calc(100vh + ${length})` }}>
      <div ref={pinned} style={{ position: 'sticky', top: 0, height: '100vh' }}>
        {children}
      </div>
      {webgl && (
        <UseCanvas>
          <PinnedGroup area={area} pinned={pinned} scene={Scene} />
        </UseCanvas>
      )}
    </section>
  )
}

function PinnedGroup({
  area,
  pinned,
  scene: Scene,
}: {
  area: { current: HTMLElement }
  pinned: { current: HTMLElement }
  scene: ComponentType<PinnedSceneProps>
}) {
  const group = useRef<Group>(null!)
  const progress = useRef(0)
  const viewport = useWindowSize() // not useThree().size: that includes the overscan
  const { scaleMultiplier, requestRender } = useScrollRig()
  const { bounds, inViewport } = useTracker(area, { rootMargin: '50%' })

  useFrame(() => {
    if (!inViewport || !pinned.current) return // the scene outlives the element by a frame when the page changes
    const height = pinned.current.offsetHeight
    // the same as `position: sticky; top: 0`, for the scroll position of this frame
    const top = Math.max(bounds.top, Math.min(0, bounds.bottom - height))
    group.current.position.y = (viewport.height / 2 - top - height / 2) * scaleMultiplier
    progress.current = Math.min(1, Math.max(0, -bounds.top / (bounds.height - height)))
    // ScrollScene does this for you. Outside of one, nothing is drawn without it
    requestRender()
  })

  return (
    <group ref={group} visible={inViewport}>
      <Scene width={viewport.width * scaleMultiplier} height={viewport.height * scaleMultiplier} progress={progress} />
    </group>
  )
}
