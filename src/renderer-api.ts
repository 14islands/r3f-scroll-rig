import { config } from './config'
import { Vector2, WebGLRenderer, Scene, Camera } from 'three'
import { invalidate } from '@react-three/fiber'

import { setAllCulled } from './utils/helpers'

const viewportSize = new Vector2()

// `top` is the distance from the bottom edge of the canvas, as WebGL counts. WebGPURenderer counts from the top edge,
// also when it falls back to WebGL 2
const fromOrigin = (gl: any, top: number, height: number) =>
  gl.isWebGPURenderer ? gl.getSize(viewportSize).y - top - height : top

// The browser empties a WebGL canvas between frames. WebGPURenderer draws into a texture that keeps the last frame, and
// viewports turn `autoClear` off. Right before the first pass, so a frame that draws nothing keeps showing the last one
export const clearLastFrame = (gl: any) => {
  if (!config.clearPending) return
  config.clearPending = false
  gl.clear()
}

// Flag that we need global rendering (full screen)
// Layer 0 is always included in a global render pass
export const requestRender = (layers = [0]) => {
  let mask = config.globalRenderMask | 1
  for (let i = 0; i < layers.length; i++) mask |= 1 << layers[i]
  config.globalRenderMask = mask
}

export const renderScissor = ({
  gl,
  scene,
  camera,
  left,
  top,
  width,
  height,
  layer = 0,
  autoClear = false,
  clearDepth = false,
}: any) => {
  if (!scene || !camera) return
  clearLastFrame(gl)
  gl.autoClear = autoClear
  gl.setScissor(left, fromOrigin(gl, top, height), width, height)
  gl.setScissorTest(true)
  camera.layers.set(layer)
  clearDepth && gl.clearDepth()
  gl.render(scene, camera)
  gl.setScissorTest(false)
  config.scenePassRendered = true
}

export const renderViewport = ({
  gl,
  scene,
  camera,
  left,
  top,
  width,
  height,
  layer = 0,
  scissor = true,
  autoClear = false,
  clearDepth = false,
}: any) => {
  if (!scene || !camera) return
  clearLastFrame(gl)
  gl.getSize(viewportSize)
  gl.autoClear = autoClear
  const y = fromOrigin(gl, top, height)
  gl.setViewport(left, y, width, height)
  gl.setScissor(left, y, width, height)
  gl.setScissorTest(scissor)
  camera.layers.set(layer)
  clearDepth && gl.clearDepth()
  gl.render(scene, camera)
  gl.setScissorTest(false)
  gl.setViewport(0, 0, viewportSize.x, viewportSize.y)
  config.scenePassRendered = true
}

export const preloadScene = (
  { scene, camera, layer = 0 }: { scene?: Scene; camera?: Camera; layer?: number },
  callback?: () => void
) => {
  config.preloadQueue.push((gl: WebGLRenderer, globalScene: Scene, globalCamera: Camera) => {
    gl.setScissorTest(false)
    setAllCulled(scene || globalScene, false)
    ;(camera || globalCamera).layers.set(layer)
    gl.render(scene || globalScene, camera || globalCamera)
    setAllCulled(scene || globalScene, true)
    callback && callback()
  })
  // auto trigger a new frame for the preload
  invalidate()
}
