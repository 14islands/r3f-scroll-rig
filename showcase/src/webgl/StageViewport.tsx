import { useMemo, useState, type ReactNode } from 'react'
import { createPortal, useFrame } from '@react-three/fiber'
import { useScrollRig, useWindowSize } from '@14islands/r3f-scroll-rig'
import { PerspectiveCamera, Scene } from 'three'

import { VIEWPORT_PRIORITY } from '../canvas/Post'
import { overscan } from '../hooks/device'
import type { StageSceneProps } from './StageScene'

/**
 * A viewport that holds still with its <Stage>. ViewportScrollScene follows elements that scroll with the page. This is
 * the same idea for a `position: sticky` one: its own scene and camera, drawn with the rig's renderViewport() into the
 * part of the canvas that the stage covers.
 */
export function StageViewport({
  stage,
  width,
  height,
  visible,
  children,
}: StageSceneProps & { visible: boolean; children: (camera: PerspectiveCamera) => ReactNode }) {
  const [scene] = useState(() => new Scene())
  const camera = useMemo(() => new PerspectiveCamera(), [])
  const { renderViewport, scaleMultiplier: unit } = useScrollRig()
  const viewport = useWindowSize()

  useFrame(({ gl }) => {
    if (!visible || stage.shown <= 0) return
    const h = height / unit
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    renderViewport({
      gl,
      scene,
      camera,
      left: 0,
      top: viewport.height * (1 + overscan) - stage.top - h, // from the bottom of the canvas
      width: width / unit,
      height: h,
      clearDepth: true,
    })
  }, VIEWPORT_PRIORITY)

  return createPortal(children(camera), scene, { camera })
}
