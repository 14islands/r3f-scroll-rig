import { useRef, useState } from 'react'
import { UseCanvas } from '@14islands/r3f-scroll-rig'

import { FlowPlace } from '../sand/Places'
import { Solid } from '../sand/Solid'
import { SolidText } from './parts'
import { useSand } from '../sand/world'

export function Hero() {
  const section = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const [version, setVersion] = useState(0)
  const status = useSand((s) => s.status)
  const running = status === 'running' || status === 'loading'

  return (
    <section ref={section} className="hero">
      <SolidText shape="lines" className="hero-lead">
        {running
          ? 'This is an <h1>, and sand lands on it. Click it and type something else.'
          : 'This is an <h1>. With WebGPU, sand lands on it.'}
      </SolidText>
      <h1
        ref={heading}
        className="hero-title"
        contentEditable={running ? 'plaintext-only' : undefined}
        suppressContentEditableWarning
        spellCheck={false}
        aria-label="Heading, editable"
        onInput={() => setVersion((v) => v + 1)}
      >
        Solid HTML
      </h1>
      <UseCanvas version={version}>
        <Solid track={heading} version={version} />
      </UseCanvas>
      <UseCanvas>
        <FlowPlace track={section} station={0} />
      </UseCanvas>
    </section>
  )
}
