'use client'
import { Suspense, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { UseCanvas, ViewportScrollScene, type ViewportScrollSceneChildProps } from '@14islands/r3f-scroll-rig'
import type { Mesh } from 'three'

import { useWebGL } from './SiteCanvas'

/**
 * A 3D object with its own camera and lights in the place of an element. Post-processing of the global scene doesn't
 * reach it. Use a ScrollScene for anything flat, or that should share the global camera.
 */
export function ModelViewer({ color, className }: { color: string; className?: string }) {
  const el = useRef<HTMLDivElement>(null!)
  const webgl = useWebGL()
  return (
    <div ref={el} className={className}>
      {!webgl && <p>What people see without WebGL</p>}
      {webgl && (
        // What's inside is rendered by the canvas, not by this component: it doesn't see new props and state unless
        // they're also props of <UseCanvas>, which passes them on to its child
        <UseCanvas color={color}>
          <Viewer track={el} color={color} />
        </UseCanvas>
      )}
    </div>
  )
}

function Viewer({ track, color }: { track: { current: HTMLDivElement }; color: string }) {
  return (
    // `hud`: on top of the global scene
    <ViewportScrollScene track={track} hud camera={{ fov: 30 }}>
      {(props) => (
        <Suspense fallback={null}>
          <ambientLight intensity={1} />
          <directionalLight position={[1, 2, 3]} intensity={3} />
          <Spinning {...props} color={color} />
        </Suspense>
      )}
    </ViewportScrollScene>
  )
}

function Spinning({ scale, inViewport, color }: ViewportScrollSceneChildProps & { color: string }) {
  const mesh = useRef<Mesh>(null!)
  const invalidate = useThree((s) => s.invalidate)

  useFrame((_, delta) => {
    if (!inViewport) return
    // the first frame after a pause has the whole pause as its delta
    mesh.current.rotation.y += Math.min(delta, 0.05) * 0.5
    invalidate() // frameloop="demand": it moves by itself, so it asks for the next frame
  })

  // relative to the element, so it fits at every screen size
  const size = Math.min(scale[0], scale[1]) * 0.5
  return (
    <mesh ref={mesh} scale={size}>
      <icosahedronGeometry args={[1, 0]} />
      <meshStandardMaterial color={color} flatShading />
    </mesh>
  )
}
