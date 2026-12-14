// Persistent canvas children shared between "pages" with the same UseCanvas id.
// Control `page`: 'a' | 'b' | 'ab' (both mounted, like during a page transition) | 'none'
// Param `dispose`: dispose prop for the shared mesh (default false)
import React, { useRef } from 'react'
import { UseCanvas, ScrollScene } from '@14islands/r3f-scroll-rig'
import { TestCanvas, BoxMesh, rig, useControl, useMountLog, bool } from '../harness'
import { TestScrollbar } from './basic'

// Canvas side: one instance that follows whichever tracker it is given
function Hero({ track, inactive }: { track: any; inactive?: boolean }) {
  const id = useMountLog('hero')
  rig.values.hero = { id, inactive: !!inactive, trackId: track?.current?.id }
  return (
    <ScrollScene track={track}>
      {(props: any) => <BoxMesh name="hero-mesh" color="#ff00ff" scale={props.scale} inactive={inactive} />}
    </ScrollScene>
  )
}

function HeroSlot({ id, style }: { id: string; style: React.CSSProperties }) {
  const el = useRef<HTMLDivElement>(null!)
  const dispose = bool('dispose', false)
  return (
    <div
      ref={el}
      id={id}
      className="slot"
      data-gl="#ff00ff"
      style={{ position: 'absolute', outline: '1px dashed gray', ...style }}
    >
      <UseCanvas id="hero" dispose={dispose} track={el}>
        {(props: any) => <Hero track={props.track} inactive={props.inactive} />}
      </UseCanvas>
    </div>
  )
}

function PageA() {
  return <HeroSlot id="a" style={{ top: 100, left: 100, width: 300, height: 200 }} />
}

function PageB() {
  return <HeroSlot id="b" style={{ top: 360, left: 640, width: 200, height: 300 }} />
}

export default function Persist() {
  const page = useControl<string>('page', 'a')
  return (
    <>
      <TestCanvas />
      <TestScrollbar />
      <div style={{ position: 'relative', height: 2400 }}>
        {(page === 'a' || page === 'ab') && <PageA />}
        {(page === 'b' || page === 'ab') && <PageB />}
      </div>
    </>
  )
}
