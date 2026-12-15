// Render API: requestRender() with layers and preloadScene().
// Control `layer1`: when true, the green mesh (on layer 1) requests a render of layer 1.
// rig.values.preload(): queues a preloadScene() of the global scene
import React, { useEffect, useRef } from 'react'
import { invalidate, useFrame } from '@react-three/fiber'
import { UseCanvas, ScrollScene, useScrollRig } from '@14islands/r3f-scroll-rig'
import { TestCanvas, BoxMesh, rig, useControl } from '../harness'
import { TestScrollbar } from './basic'

function Layer1Mesh({ scale }: any) {
  const enabled = useControl('layer1', false)
  const { requestRender } = useScrollRig()
  useEffect(() => invalidate(), [enabled])
  useFrame(() => {
    if (enabled) requestRender([1])
  })
  return <BoxMesh name="layer1" color="#00ff00" scale={scale} layers={1} />
}

function Preloader() {
  const { preloadScene } = useScrollRig()
  useEffect(() => {
    rig.values.preload = () => preloadScene({}, () => rig.event('preloaded'))
  }, [])
  return null
}

function Tracked({ id, top, children }: any) {
  const el = useRef<HTMLDivElement>(null!)
  return (
    <div
      ref={el}
      id={id}
      style={{ position: 'absolute', top, left: 200, width: 300, height: 200, outline: '1px dashed gray' }}
    >
      <UseCanvas>
        <ScrollScene track={el}>{(props: any) => children(props)}</ScrollScene>
      </UseCanvas>
    </div>
  )
}

export default function RenderApi() {
  return (
    <>
      <TestCanvas>
        <Preloader />
      </TestCanvas>
      <TestScrollbar />
      <div style={{ position: 'relative', height: 4000 }}>
        <Tracked id="layer0" top={100}>
          {(props: any) => <BoxMesh name="layer0" color="#ff0000" scale={props.scale} />}
        </Tracked>
        <Tracked id="layer1" top={360}>
          {(props: any) => <Layer1Mesh scale={props.scale} />}
        </Tracked>
        <Tracked id="offscreen" top={3000}>
          {(props: any) => <BoxMesh name="offscreen" color="#0000ff" scale={props.scale} />}
        </Tracked>
      </div>
    </>
  )
}
