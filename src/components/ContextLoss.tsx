import { useThree } from '@react-three/fiber'

import { useLayoutEffect } from '../hooks/useIsomorphicLayoutEffect'
import { requestRender } from '../renderer-api'
import { useCanvasStore } from '../store'

/**
 * A browser can take the WebGL context away, mostly on phones while the page is in the background. Shows the DOM version
 * of the page until it gives it back. Everything inside the canvas stays mounted: three.js uploads it again.
 *
 * The same for the GPU device of a WebGPURenderer. That renderer doesn't start again, so the DOM version stays.
 */
export const ContextLoss = () => {
  const gl = useThree((s) => s.gl)
  const invalidate = useThree((s) => s.invalidate)

  useLayoutEffect(() => {
    const canvas = gl.domElement
    const { classList } = document.documentElement
    let lost = false

    const onLost = () => {
      // the app can have turned WebGL off itself, and then it's not ours to turn on again
      if (lost || !useCanvasStore.getState().isCanvasAvailable) return
      lost = true
      classList.remove('js-has-global-canvas')
      classList.add('js-global-canvas-error')
      useCanvasStore.setState({ isCanvasAvailable: false, isContextLost: true })
    }

    // three.js listens too, and set itself up again by now: its listener is older
    const onRestored = () => {
      if (!lost) return
      lost = false
      classList.remove('js-global-canvas-error')
      classList.add('js-has-global-canvas')
      useCanvasStore.setState({ isCanvasAvailable: true, isContextLost: false })
      // the canvas is empty, and with frameloop="demand" nobody else asks for a frame
      requestRender()
      invalidate()
    }

    const reset = () => {
      if (!lost) return
      classList.remove('js-global-canvas-error')
      useCanvasStore.setState({ isContextLost: false })
    }

    const renderer = gl as any
    if (renderer.isWebGPURenderer) {
      const { onDeviceLost } = renderer
      renderer.onDeviceLost = (info: unknown) => {
        onDeviceLost.call(renderer, info)
        onLost()
      }
      return () => {
        renderer.onDeviceLost = onDeviceLost
        reset()
      }
    }

    canvas.addEventListener('webglcontextlost', onLost)
    canvas.addEventListener('webglcontextrestored', onRestored)
    // lost before the scene mounted
    if ((gl as any).getContext?.()?.isContextLost?.()) onLost()

    return () => {
      // R3F drops the context of an unmounted canvas half a second later. That's no reason for a fallback
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      reset()
    }
  }, [gl])

  return null
}
