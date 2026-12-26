// The examples of the agent skill (skills/r3f-scroll-rig/examples), on one page
import React, { useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Mesh } from 'three'

import { ModelViewer } from '../../../../skills/r3f-scroll-rig/examples/ModelViewer'
import { Openings } from '../../../../skills/r3f-scroll-rig/examples/Openings'
import { PinnedScene, type PinnedSceneProps } from '../../../../skills/r3f-scroll-rig/examples/PinnedScene'
import { SiteCanvas } from '../../../../skills/r3f-scroll-rig/examples/SiteCanvas'
import { WebGLImage } from '../../../../skills/r3f-scroll-rig/examples/WebGLImage'
import { useControl } from '../harness-core'

function PinnedBox({ width, height, scrollState }: PinnedSceneProps) {
  const mesh = useRef<Mesh>(null!)
  useFrame(() => mesh.current.position.setX((scrollState.pinned - 0.5) * width * 0.5))
  return (
    <mesh ref={mesh} scale={[width * 0.3, height * 0.2, 1]}>
      <planeGeometry />
      <meshBasicMaterial color="#00ff00" />
    </mesh>
  )
}

export default function Skill() {
  const page = useRef<HTMLDivElement>(null!)
  const [color, setColor] = useState('#ff0000')
  const ownCamera = useControl('ownCamera', false)
  return (
    <>
      <style>{`
        body { margin: 0; background: #fff }
        main { position: relative; z-index: 1 }
        .image { margin: 60px 20px; width: 220px; aspect-ratio: 1 }
        .model { margin: 60px 20px 600px; height: 300px }
      `}</style>
      <SiteCanvas page={page} />
      <main ref={page} id="content">
        <WebGLImage src="/assets/split.png" alt="" className="image" />
        <PinnedScene scene={PinnedBox} length="100vh" ownCamera={ownCamera}>
          <h2 id="title">Pinned</h2>
        </PinnedScene>
        <button id="recolor" onClick={() => setColor('#0000ff')}>
          Recolor
        </button>
        <div id="model">
          <ModelViewer color={color} className="model" />
        </div>
        <div id="openings">
          <Openings
            src="/assets/split.png"
            alt=""
            height={200}
            openings={[
              { left: 10, top: 20, width: 40, height: 60 },
              { left: 60, top: 60, width: 30, height: 100 },
            ]}
          />
        </div>
      </main>
    </>
  )
}
