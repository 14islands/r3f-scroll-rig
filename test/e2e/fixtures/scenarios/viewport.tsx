// ViewportScrollScene: own camera rendered into a GL viewport that matches the DOM element.
// Params: ortho, margin=N, hud, priority=N, fov=N, late (viewports mount on __rig.set({ viewports: true }))
// Each viewport has a full size backdrop and, in front of it, a smaller clickable mesh in its upper right quadrant
// (for R3F pointer events).
import React, { useRef } from 'react'
import { ViewportScrollScene, UseCanvas, ScrollScene } from '@14islands/r3f-scroll-rig'
import { TestCanvas, BoxMesh, rig, bool, num, params, useControl } from '../harness'
import { TestScrollbar } from './basic'

function ViewportContent({ name, color, scale }: any) {
  return (
    <>
      <BoxMesh name={name} color={color} scale={scale} />
      <mesh
        name={name + '-target'}
        position={[scale[0] * 0.25, scale[1] * 0.25, 1]}
        scale={[scale[0] * 0.3, scale[1] * 0.3, 1]}
        onClick={(e) => {
          e.stopPropagation()
          rig.event('click', { name, point: [e.point.x, e.point.y] })
        }}
        onPointerOver={() => rig.event('pointerover', { name })}
        onPointerOut={() => rig.event('pointerout', { name })}
      >
        <planeGeometry />
        {/* same color as the backdrop: raycasts hit it, pixel alignment checks never see it */}
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
    </>
  )
}

function ViewportBox({ i, color, top, left, width, height }: any) {
  const el = useRef<HTMLDivElement>(null!)
  const camera = params.has('fov') ? { fov: num('fov') } : undefined
  return (
    <div
      ref={el}
      id={`vp${i}`}
      data-gl={color}
      data-gl-axis="both"
      style={{ position: 'absolute', top, left, width, height, outline: '1px dashed gray' }}
    >
      <UseCanvas>
        <ViewportScrollScene
          track={el}
          orthographic={bool('ortho')}
          margin={num('margin', 0)}
          hud={bool('hud')}
          camera={camera}
          {...(params.has('priority') ? { priority: num('priority') } : {})}
        >
          {(props: any) => <ViewportContent name={`vp${i}`} color={color} scale={props.scale} />}
        </ViewportScrollScene>
      </UseCanvas>
    </div>
  )
}

// a regular ScrollScene on the same page: global pass + viewport passes
function GlobalBox() {
  const el = useRef<HTMLDivElement>(null!)
  return (
    <div
      ref={el}
      id="global"
      data-gl="#ffff00"
      style={{ position: 'absolute', top: 120, left: 900, width: 240, height: 200, outline: '1px dashed gray' }}
    >
      <UseCanvas>
        <ScrollScene track={el}>
          {(props: any) => <BoxMesh name="global" color="#ffff00" scale={props.scale} />}
        </ScrollScene>
      </UseCanvas>
    </div>
  )
}

export default function Viewport() {
  const root = useRef<HTMLDivElement>(null!)
  // mounted after the canvas has settled, like a viewport on a page the visitor navigates to
  const viewports = useControl('viewports', !bool('late'))
  return (
    <div ref={root} id="event-root">
      <TestCanvas eventSource={root} eventPrefix="client" />
      <TestScrollbar />
      <div style={{ position: 'relative', height: 3000 }}>
        {viewports && (
          <>
            <ViewportBox i={0} color="#ff0000" top={100} left={80} width={360} height={240} />
            <ViewportBox i={1} color="#00ff00" top={420} left={520} width={300} height={260} />
            <ViewportBox i={2} color="#0000ff" top={1300} left={200} width={420} height={280} />
          </>
        )}
        <GlobalBox />
      </div>
    </div>
  )
}
