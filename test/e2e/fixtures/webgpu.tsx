// The rig on three's WebGPURenderer: /webgpu.html, not a scenario, because three/webgpu doesn't exist in the oldest three
// the suite runs on. The harness reads the WebGL drawing buffer, so this page is checked with screenshots.
// Params: webgl (WebGPURenderer on its WebGL 2 backend)
import '@14islands/r3f-scroll-rig/css'
import React, { useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { useFrame } from '@react-three/fiber'
// @ts-ignore: the types need moduleResolution "bundler"
import { WebGPURenderer } from 'three/webgpu'
import { GlobalCanvas, SmoothScrollbar, ScrollScene, UseCanvas, ViewportScrollScene } from '@14islands/r3f-scroll-rig'

const forceWebGL = new URLSearchParams(window.location.search).has('webgl')
const state = ((window as any).__webgpu = { frames: 0, backend: '', renderer: null as any })

async function createRenderer(props: any) {
  const renderer = new WebGPURenderer({ ...props, antialias: false, forceWebGL })
  await renderer.init()
  state.renderer = renderer
  state.backend = (renderer.backend as any).isWebGPUBackend ? 'webgpu' : 'webgl'
  return renderer
}

function Frames() {
  useFrame(() => void state.frames++)
  return null
}

const Plane = ({ color, scale }: any) => (
  <mesh scale={scale}>
    <planeGeometry />
    <meshBasicMaterial color={color} toneMapped={false} />
  </mesh>
)

const BOXES: [id: string, color: string, top: number, left: number, Scene: any, props?: object][] = [
  ['scene', '#ff0000', 60, 80, ScrollScene],
  ['scissor', '#00ff00', 60, 480, ScrollScene, { scissor: true }],
  ['viewport', '#0000ff', 60, 880, ViewportScrollScene],
  ['debug', '', 420, 80, ScrollScene],
  ['viewport-low', '#00ffff', 900, 880, ViewportScrollScene],
]

function Box({ id, color, top, left, Scene, ...props }: any) {
  const el = useRef<HTMLDivElement>(null!)
  return (
    <div ref={el} id={id} style={{ position: 'absolute', top, left, width: 300, height: 180 }}>
      <UseCanvas>
        <Scene track={el} {...props}>
          {color && (({ scale }: any) => <Plane color={color} scale={scale} />)}
        </Scene>
      </UseCanvas>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <>
    <GlobalCanvas dpr={1} flat frameloop="demand" gl={createRenderer as any} style={{ pointerEvents: 'none' }}>
      <Frames />
    </GlobalCanvas>
    <SmoothScrollbar />
    <div style={{ position: 'relative', height: 2400 }}>
      {BOXES.map(([id, color, top, left, Scene, props]) => (
        <Box key={id} {...{ id, color, top, left, Scene, ...props }} />
      ))}
    </div>
  </>
)
