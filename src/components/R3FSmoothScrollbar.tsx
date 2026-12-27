import React, { forwardRef } from 'react'
import { SmoothScrollbar } from '../scrollbar/SmoothScrollbar'
import { ISmoothScrollbar } from '../scrollbar/SmoothScrollbarTypes'
import { addEffect, invalidate } from '@react-three/fiber'
import { useCanvasStore } from '../store'

// R3F's frameloop keeps running without a WebGL context
const hasFrameloop = (s: { isCanvasAvailable: boolean; isContextLost: boolean }) =>
  s.isCanvasAvailable || s.isContextLost

const requestFrame = () => {
  if (hasFrameloop(useCanvasStore.getState())) invalidate()
}

// Always the same component: with another one per frameloop, the children would mount again when the canvas is ready
function R3FSmoothScrollbar(props: ISmoothScrollbar, ref: any) {
  const isDriven = useCanvasStore(hasFrameloop)
  return <SmoothScrollbar ref={ref} invalidate={requestFrame} addEffect={isDriven ? addEffect : undefined} {...props} />
}

export default forwardRef<any, ISmoothScrollbar>(R3FSmoothScrollbar)
