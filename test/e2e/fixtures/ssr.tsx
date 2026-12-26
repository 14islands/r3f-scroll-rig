// A page rendered on the server (`/ssr` in server.mjs), hydrated here. The harness reads the URL while it loads, which
// doesn't work on a server, so this page only uses the rig itself.
import '@14islands/r3f-scroll-rig/css'
import React, { useRef } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { GlobalCanvas, SmoothScrollbar, UseCanvas, ScrollScene } from '@14islands/r3f-scroll-rig'

function Box() {
  const el = useRef<HTMLDivElement>(null!)
  return (
    <div ref={el} style={{ height: 150, width: 150, margin: '100px 40px' }}>
      <UseCanvas>
        <ScrollScene track={el}>
          {({ scale }) => (
            <mesh scale={scale as any}>
              <planeGeometry />
              <meshBasicMaterial color="red" />
            </mesh>
          )}
        </ScrollScene>
      </UseCanvas>
    </div>
  )
}

export function App() {
  return (
    <>
      <GlobalCanvas
        scrollWithPage="touch"
        frameloop="demand"
        flat
        gl={{ failIfMajorPerformanceCaveat: false }}
        onCreated={() => ((window as any).canvasCreated = true)}
      />
      <SmoothScrollbar enabled={false} />
      <main style={{ position: 'relative' }}>
        {Array.from({ length: 12 }, (_, i) => (
          <Box key={i} />
        ))}
      </main>
    </>
  )
}

if (typeof document !== 'undefined') hydrateRoot(document.getElementById('root')!, <App />)
