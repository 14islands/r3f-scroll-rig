import React, { forwardRef } from 'react'
import { SmoothScrollbar } from '../scrollbar/SmoothScrollbar'
import { ISmoothScrollbar } from '../scrollbar/SmoothScrollbarTypes'
import { addEffect, invalidate } from '@react-three/fiber'
import { useCanvasStore } from '../store'

function R3FSmoothScrollbar(props: ISmoothScrollbar, ref: any) {
  // R3F's frameloop keeps running without a WebGL context: no reason to start over with another Lenis
  const hasFrameloop = useCanvasStore((s) => s.isCanvasAvailable || s.isContextLost)
  if (!hasFrameloop) return <SmoothScrollbar key="native" ref={ref} {...props} />
  return <SmoothScrollbar key="r3f" ref={ref} invalidate={invalidate} addEffect={addEffect} {...props} />
}

export default forwardRef<any, ISmoothScrollbar>(R3FSmoothScrollbar)
