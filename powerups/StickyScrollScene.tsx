import React, { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { Group } from 'three'
import vecn from 'vecn'
// @ts-ignore
import lerp from '@14islands/lerp'

import { ScrollScene, useScrollRig, useWindowSize } from '@14islands/r3f-scroll-rig'

// Sticky mesh that covers full viewport size
const StickyChild = ({
  children,
  childTop,
  childBottom,
  scrollState,
  parentScale,
  childScale,
  scaleMultiplier,
  priority,
  stickyLerp = 1.0,
  offsetTop = 0,
  offsetX = 0,
}: any) => {
  const group = useRef<Group>(null!)
  const size = useWindowSize() // the viewport: the canvas can be taller (`overscan`)

  useFrame((_, delta) => {
    if (!scrollState.inViewport) return

    const topOffset = (childTop - offsetTop) / size.height
    const bottomOffset = (childBottom / parentScale[1]) * scaleMultiplier

    //  move to top of sticky area
    const yTop = parentScale[1] * 0.5 - childScale[1] * 0.5 - offsetTop * scaleMultiplier
    const yBottom = -parentScale[1] * 0.5 + childScale[1] * 0.5
    const ySticky =
      -childTop * scaleMultiplier +
      yTop -
      (scrollState.viewport - 1) * size.height * scaleMultiplier +
      offsetTop * scaleMultiplier

    let y = group.current.position.y

    // enter
    if (scrollState.viewport + topOffset < 1) {
      y = yTop
    }
    // sticky
    else if (scrollState.visibility - bottomOffset < 1) {
      y = ySticky
    }
    // exit
    else {
      y = yBottom
    }

    group.current.position.y = lerp(group.current.position.y, y, stickyLerp, delta)
  }, priority) // must happen after ScrollScene's useFrame to be buttery

  return (
    <group ref={group} position-x={offsetX}>
      {children}
    </group>
  )
}

const renderAsSticky = (
  children: any,
  size: any,
  childStyle: any,
  parentStyle: any,
  scaleMultiplier: number,
  { stickyLerp, fillViewport, childOffsetX }: any
) => {
  return ({ scale, ...props }: any) => {
    let childScale = vecn.vec3(parseFloat(childStyle.width), parseFloat(childStyle.height), 1)
    let childTop = parseFloat(childStyle.top)
    let childBottom = size.height - childTop - childScale[1]
    let offsetX = childOffsetX

    if (fillViewport) {
      childScale = vecn.vec3(size.width, size.height, 1)
      childTop = 0
      childBottom = 0
      offsetX = 0
    }

    const offsetTop = parseFloat(parentStyle.top)

    return (
      // @ts-ignore
      <StickyChild
        offsetTop={offsetTop}
        parentScale={scale}
        childScale={childScale.times(scaleMultiplier)}
        stickyLerp={stickyLerp}
        childTop={childTop}
        childBottom={childBottom}
        offsetX={offsetX * scaleMultiplier}
        scaleMultiplier={scaleMultiplier}
        {...props}
      >
        {children({
          scale: childScale.times(scaleMultiplier),
          parentScale: scale,
          ...props,
        })}
      </StickyChild>
    )
  }
}

export const StickyScrollScene = ({ children, track, stickyLerp, fillViewport, ...props }: any) => {
  const size = useWindowSize() // the viewport: the canvas can be taller (`overscan`)
  const { scaleMultiplier } = useScrollRig()

  const internalRef = useRef(track.current)

  // if tracked element is position:sticky, track the parent instead
  // we want to track the progress of the entire sticky area
  const [childStyle, parentStyle, childOffsetX] = useMemo(() => {
    const style = getComputedStyle(track.current)

    let parentStyle
    // horizontal distance from the parent's center to the sticky child's center
    let childOffsetX = 0
    if (style.position === 'sticky') {
      internalRef.current = track.current.parentElement

      // make sure parent is relative/absolute so we get accurante offsetTop
      parentStyle = getComputedStyle(internalRef.current)
      if (parentStyle.position === 'static') {
        console.error(
          'StickyScrollScene: parent of position:sticky needs to be position:relative or position:absolute (currently set to position:static)'
        )
      }
      const childRect = track.current.getBoundingClientRect()
      const parentRect = internalRef.current.getBoundingClientRect()
      childOffsetX = childRect.left + childRect.width / 2 - (parentRect.left + parentRect.width / 2)
    } else {
      console.error('StickyScrollScene: tracked element is not position:sticky')
    }
    return [style, parentStyle, childOffsetX]
  }, [track, size])

  return (
    <ScrollScene track={internalRef} {...props}>
      {renderAsSticky(children, size, childStyle, parentStyle, scaleMultiplier, {
        stickyLerp,
        fillViewport,
        childOffsetX,
      })}
    </ScrollScene>
  )
}
