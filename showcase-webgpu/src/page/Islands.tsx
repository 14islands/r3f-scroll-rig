import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useScrollRig, UseCanvas } from '@14islands/r3f-scroll-rig'

import { Photo, SolidText } from './parts'
import type { PhotoId } from './photos'
import { Solid } from '../sand/Solid'

const ISLANDS: PhotoId[] = [
  'mountain-fog',
  'pine-hillside',
  'concrete-diagonal',
  'island-fog',
  'axel-towers',
  'dining-chairs',
  'pine-aerial',
  'arch-lines',
  'blacksand-fog',
  'oslo-white',
  'pine-mist',
  'vase-grey',
  'concrete-geometric',
  'water-mountains',
]

export function Islands() {
  const [columns, setColumns] = useState(() => (window.innerWidth < 700 ? 3 : 7))
  const [gap, setGap] = useState(1)
  const controls = useRef<HTMLDivElement>(null)
  const { reflow } = useScrollRig()
  // the page's height can stay the same: tell the rig to measure again
  useEffect(() => reflow(), [columns, gap])

  return (
    <section className="islands">
      <div className="islands-text">
        <SolidText as="h2" className="title">
          Fourteen islands
        </SolidText>
        <SolidText shape="lines" className="body">
          The same grains, now in a CSS grid. Move the sliders: they change two CSS properties, and the sand goes where
          the images go.
        </SolidText>
        <div ref={controls} className="islands-controls">
          <label>
            <span>Columns</span>
            <input type="range" min={2} max={7} value={columns} onChange={(e) => setColumns(+e.target.value)} />
            <output>{columns}</output>
          </label>
          <label>
            <span>Gap</span>
            <input type="range" min={0} max={5} step={0.5} value={gap} onChange={(e) => setGap(+e.target.value)} />
            <output>{gap}vw</output>
          </label>
        </div>
        <UseCanvas>
          <Solid track={controls} shape="box" />
        </UseCanvas>
      </div>
      <div className="islands-grid" style={{ '--columns': columns, '--gap': `${gap}vw` } as CSSProperties}>
        {ISLANDS.map((id) => (
          <Photo key={id} id={id} station={2} />
        ))}
      </div>
    </section>
  )
}
