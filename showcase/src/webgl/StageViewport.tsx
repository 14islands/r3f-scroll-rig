import { useLayoutEffect, useMemo, useState, type ReactNode, type RefObject } from 'react'
import { createPortal, useFrame } from '@react-three/fiber'
import { useScrollRig, useWindowSize } from '@14islands/r3f-scroll-rig'
import { PerspectiveCamera, Scene } from 'three'

import { VIEWPORT_PRIORITY } from '../canvas/Post'
import { overscan } from '../hooks/device'
import { boxIn, type StageSceneProps } from './StageScene'

/**
 * A viewport that holds still with its <Stage>. ViewportScrollScene follows elements that scroll with the page. This is
 * the same idea for a `position: sticky` one: its own scene and camera, drawn with the rig's renderViewport() into the
 * part of the canvas that `el` covers, an element inside the stage.
 */
export function StageViewport({
  stage,
  root,
  el,
  width,
  height,
  visible,
  children,
}: StageSceneProps & {
  el: RefObject<HTMLElement | null>
  visible: boolean
  children: (camera: PerspectiveCamera) => ReactNode
}) {
  const [scene] = useState(() => new Scene())
  const camera = useMemo(() => new PerspectiveCamera(), [])
  const { renderViewport } = useScrollRig()
  const viewport = useWindowSize()
  const [box, setBox] = useState({ left: 0, top: 0, width: 0, height: 0 })
  useLayoutEffect(() => {
    if (el.current && root.current) setBox(boxIn(el.current, root.current))
  }, [width, height])

  useFrame(({ gl }) => {
    if (!visible || stage.shown <= 0 || !box.height) return
    camera.aspect = box.width / box.height
    camera.updateProjectionMatrix()
    renderViewport({
      gl,
      scene,
      camera,
      left: box.left,
      top: viewport.height * (1 + overscan) - stage.top - box.top - box.height, // from the bottom of the canvas
      width: box.width,
      height: box.height,
      clearDepth: true,
    })
  }, VIEWPORT_PRIORITY)

  return createPortal(children(camera), scene, { camera })
}
