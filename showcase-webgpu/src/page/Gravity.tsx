import { useRef } from 'react'
import { UseCanvas } from '@14islands/r3f-scroll-rig'

import { BoxPlace } from '../sand/Places'
import { SolidText } from './parts'

export function Gravity() {
  const screen = useRef<HTMLDivElement>(null)
  return (
    <section className="gravity">
      <div ref={screen} className="gravity-screen">
        <SolidText sticky as="h2" className="gravity-title">
          Scroll to turn gravity
        </SolidText>
        <SolidText sticky shape="lines" className="body gravity-text">
          This section is position: sticky. The rig knows how far through it you are, and that number is the angle.
        </SolidText>
      </div>
      <UseCanvas>
        <BoxPlace track={screen} station={3} />
      </UseCanvas>
    </section>
  )
}
