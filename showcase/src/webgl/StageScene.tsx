import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useScrollRig, useWindowSize } from '@14islands/r3f-scroll-rig'
import type { Group } from 'three'

import type { StageState } from '../components/Stage'

export type StageSceneProps = {
  stage: StageState
  root: RefObject<HTMLElement | null> // the sticky element
  width: number // its size, world units
  height: number
}

/**
 * The canvas side of <Stage>: a group on the center of the pinned element. The DOM side has worked out where that is
 * (StageState.top) before the frame starts, so scene and element move in the same frame.
 */
export function StageCanvas({
  stage,
  root,
  visible,
  size,
  scene,
}: {
  stage: StageState
  root: RefObject<HTMLElement | null>
  visible: boolean
  size: { width: number; height: number }
  scene: (props: StageSceneProps) => ReactNode
}) {
  const group = useRef<Group>(null!)
  const { scaleMultiplier: unit, requestRender } = useScrollRig()
  const viewport = useWindowSize()

  // before the frame callbacks of the scene inside
  useFrame(() => {
    if (!visible) return
    group.current.position.y = (viewport.height / 2 - stage.top - size.height / 2) * unit
    requestRender()
  }, -5)

  return (
    <group ref={group} visible={visible}>
      {size.width > 0 && scene({ stage, root, width: size.width * unit, height: size.height * unit })}
    </group>
  )
}

/** Where an element sits on the stage: px from the center of the stage, y up. Undoes the transform of `flat`. */
export function boxIn(el: HTMLElement, root: HTMLElement, flat?: HTMLElement | null) {
  const transform = flat?.style.transform
  if (flat) flat.style.transform = 'none'
  const a = el.getBoundingClientRect()
  const b = root.getBoundingClientRect()
  if (flat) flat.style.transform = transform!
  return {
    x: a.left + a.width / 2 - b.left - b.width / 2,
    y: b.top + b.height / 2 - a.top - a.height / 2,
    left: a.left - b.left,
    top: a.top - b.top,
    width: a.width,
    height: a.height,
  }
}

/** A group on the center of an element inside the stage */
export function Place({
  el,
  root,
  width,
  height,
  z = 0,
  children,
}: Omit<StageSceneProps, 'stage'> & {
  el: RefObject<HTMLElement | null>
  z?: number
  children: (scale: [number, number, number]) => ReactNode
}) {
  const { scaleMultiplier: unit } = useScrollRig()
  const invalidate = useThree((s) => s.invalidate)
  const [box, setBox] = useState<{ x: number; y: number; scale: [number, number, number] } | null>(null)
  useLayoutEffect(() => {
    if (!el.current || !root.current) return
    const { x, y, width: w, height: h } = boxIn(el.current, root.current)
    setBox({ x: x * unit, y: y * unit, scale: [w * unit, h * unit, 1] })
    invalidate()
  }, [width, height, unit])
  return box && <group position={[box.x, box.y, z]}>{children(box.scale)}</group>
}
