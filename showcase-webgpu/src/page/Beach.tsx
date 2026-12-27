import { useState } from 'react'
import { Photo, SolidText } from './parts'
import { credits } from './photos'

const INSTALL = 'npm i @14islands/r3f-scroll-rig@next'

export function Beach() {
  const [copied, setCopied] = useState(false)
  return (
    <section className="beach">
      <div className="beach-text">
        <SolidText as="h2" className="title">
          Back to the beach
        </SolidText>
      </div>
      <div className="beach-photo">
        <Photo id="seashore-gray" station={4} large />
        <div className="beach-over">
          <button
            type="button"
            className="install"
            onClick={() => navigator.clipboard?.writeText(INSTALL).then(() => setCopied(true))}
          >
            <code>{INSTALL}</code>
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <nav>
            <a href="https://github.com/14islands/r3f-scroll-rig/tree/develop/showcase-webgpu">Source of this page</a>
            <a href="https://github.com/14islands/r3f-scroll-rig">Library</a>
            <a href="https://14islands.com">14islands</a>
          </nav>
        </div>
      </div>
      <p className="credits">Photos from Unsplash by {credits.join(', ')}. Type: Archivo.</p>
    </section>
  )
}
