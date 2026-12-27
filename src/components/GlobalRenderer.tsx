import { useRef } from 'react'
import { useThree, useFrame, invalidate } from '@react-three/fiber'

import { useLayoutEffect } from '../hooks/useIsomorphicLayoutEffect'
import { config } from '../config'
import { useCanvasStore } from '../store'
import { useScrollRig } from '../hooks/useScrollRig'
import { clearLastFrame } from '../renderer-api'

/**
 * Global render loop to avoid double renders on the same frame
 */
export const GlobalRenderer = () => {
  const gl = useThree((s) => s.gl)
  const frameloop = useThree((s) => s.frameloop)
  const globalClearDepth = useCanvasStore((state) => state.globalClearDepth)
  const globalPriority = useCanvasStore((state) => state.globalPriority)
  const scrollRig = useScrollRig()

  // https://threejs.org/docs/#api/en/renderers/WebGLRenderer.debug
  useLayoutEffect(() => {
    gl.debug.checkShaderErrors = scrollRig.debug
  }, [scrollRig.debug])

  // PRELOAD RENDER LOOP
  useFrame(({ camera, scene }) => {
    config.clearPending = !!(gl as any).isWebGPURenderer
    if (!config.preloadQueue.length) return
    // Render preload frames first and clear directly
    config.preloadQueue.forEach((render) => render(gl, scene, camera))
    // cleanup
    gl.clear()
    config.preloadQueue = []
    // trigger new frame to get correct visual state after all preloads
    scrollRig.debug && console.log('GlobalRenderer', 'preload complete. trigger global render')
    scrollRig.requestRender()
    invalidate()
  }, config.PRIORITY_PRELOAD)

  // true if the last frame rendered the global scene
  const renderedGlobal = useRef(false)

  // GLOBAL RENDER LOOP
  useFrame(({ camera, scene }) => {
    const renderMask = config.globalRenderMask

    // Render if requested or if always on
    if (frameloop === 'always' || renderMask) {
      // render requested layers, or the default layer
      camera.layers.mask = renderMask || 1
      if (!gl.autoClear) clearLastFrame(gl)

      // render as HUD over any other renders by default
      globalClearDepth && gl.clearDepth()
      gl.render(scene, camera)
      renderedGlobal.current = true
    } else if (renderedGlobal.current) {
      // Nothing asked for a render, but the last frame drew the global scene: something that was
      // visible has been hidden. A frame that draws nothing keeps showing the previous image,
      // so render once more without it.
      renderedGlobal.current = false
      camera.layers.mask = 1
      if (!gl.autoClear && !config.scenePassRendered) gl.clear()
      gl.render(scene, camera)
    }
    // cleanup for next frame
    config.globalRenderMask = 0
    config.scenePassRendered = false
    config.clearPending = false
  }, globalPriority) // Take over rendering

  return null
}
