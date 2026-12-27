import { useEffect, useRef, useState } from 'react'
import { SmoothScrollbar } from '@14islands/r3f-scroll-rig'

import { Canvas } from './canvas/Canvas'
import { hasWebGPU, reducedMotion } from './canvas/device'
import { Header } from './page/Header'
import { Hero } from './page/Hero'
import { Mould } from './page/Mould'
import { Islands } from './page/Islands'
import { Gravity } from './page/Gravity'
import { Beach } from './page/Beach'
import { useSand } from './sand/world'

export function App() {
  const page = useRef<HTMLDivElement>(null)
  const [supported, setSupported] = useState<boolean>()
  const [on, setOn] = useState(!reducedMotion)

  useEffect(() => {
    hasWebGPU().then(setSupported)
  }, [])
  const running = !!supported && on
  useEffect(() => {
    if (supported !== undefined && !running) useSand.setState({ status: supported ? 'off' : 'unavailable' })
    if (running) useSand.setState({ status: 'loading' })
  }, [supported, running])

  return (
    <>
      {running && <Canvas eventSource={page} />}
      <SmoothScrollbar enabled={!reducedMotion} />
      <div ref={page} className="page">
        <Header on={running} onToggle={supported ? () => setOn(!on) : undefined} />
        <main>
          <Hero />
          <Mould />
          <Islands />
          <Gravity />
          <Beach />
        </main>
      </div>
    </>
  )
}
