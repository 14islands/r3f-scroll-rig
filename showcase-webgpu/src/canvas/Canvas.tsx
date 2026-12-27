import type { RefObject } from 'react'
import { GlobalCanvas } from '@14islands/r3f-scroll-rig'
import { WebGPURenderer } from 'three/webgpu'

import { Sand } from '../sand/Sand'
import { grains, isTouch, overscan, stride } from './device'
import { useSand } from '../sand/world'

async function createRenderer(props: any) {
  const renderer = new WebGPURenderer({ ...props, antialias: false, depth: false, powerPreference: 'high-performance' })
  await renderer.init()
  return renderer
}

/**
 * One canvas behind the page, on three's WebGPURenderer: that's the `gl` prop, the rest is a normal scroll rig setup.
 * `frameloop="demand"`: when every grain is in its place, nothing runs.
 */
export function Canvas({ eventSource }: { eventSource: RefObject<HTMLElement | null> }) {
  return (
    <GlobalCanvas
      gl={createRenderer as any}
      frameloop="demand"
      flat
      scrollWithPage="touch"
      overscan={isTouch ? overscan : undefined}
      dpr={[1, isTouch ? 1.5 : 2]}
      eventSource={eventSource as RefObject<HTMLElement>}
      eventPrefix="client"
      style={{ pointerEvents: 'none', zIndex: 0 }}
      onError={() => useSand.setState({ status: 'unavailable' })}
    >
      <Sand grains={grains} stride={stride} overscan={overscan} />
    </GlobalCanvas>
  )
}
