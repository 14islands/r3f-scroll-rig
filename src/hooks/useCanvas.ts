import { useEffect, useMemo, useCallback, useContext, useState, ReactNode } from 'react'
import { MathUtils } from 'three'
import { context as r3fContext } from '@react-three/fiber'

import { useCanvasStore } from '../store'
import { useLayoutEffect } from '../hooks/useIsomorphicLayoutEffect'

import { ScrollRigState } from '../hooks/useScrollRig'
let instances = 0

/**
 * Adds THREE.js object to the GlobalCanvas while the component is mounted
 * @param {object} object THREE.js object3d
 */
function useCanvas(
  object: ReactNode | ((props: ScrollRigState) => ReactNode),
  props: any = {},
  { key, dispose = true }: { key?: string; dispose?: boolean } = {}
) {
  const updateCanvas = useCanvasStore((state) => state.updateCanvas)
  const renderToCanvas = useCanvasStore((state) => state.renderToCanvas)
  const removeFromCanvas = useCanvasStore((state) => state.removeFromCanvas)

  // auto generate uuid v4 key
  const uniqueKey = useMemo(() => key || MathUtils.generateUUID(), [])

  // this user's own props slot on the shared canvas child
  const [instance] = useState(() => ++instances)
  // used inside the GlobalCanvas (for instance pre-rendered in its children): a default that users on the page override
  const priority = useContext(r3fContext) ? 0 : 1

  // render to canvas if not mounted already
  useLayoutEffect(() => {
    renderToCanvas(uniqueKey, object, props, instance, priority)
  }, [uniqueKey])

  // remove from canvas if no usage (after render so new users have time to register)
  useEffect(() => {
    return () => {
      removeFromCanvas(uniqueKey, dispose, instance)
    }
  }, [uniqueKey])

  // return function that can set new props on the canvas component
  const set = useCallback(
    (props: any) => {
      updateCanvas(uniqueKey, props, instance)
    },
    [updateCanvas, uniqueKey]
  )

  // auto update props when they change
  useEffect(() => {
    set(props)
  }, [...Object.values(props)])

  return set
}

export { useCanvas }
