import { useRef, useState } from 'react'

import { Page } from '../components/chapter/Page'
import { ChapterHero } from '../components/chapter/ChapterHero'
import { NextChapter } from '../components/chapter/NextChapter'
import { Section } from '../components/chapter/Section'
import { Segmented } from '../components/demo/Segmented'
import { ViewportFrame } from '../webgl/viewports/ViewportFrame'
import { BlocksScene, PebbleScene, RingScene, VaseScene } from '../webgl/viewports/scenes'
import { Drawings } from './viewports/Drawings'
import { chapterByPath } from '../data/chapters'
import c from '../components/chapter/Chapter.module.css'
import { isTouch } from '../hooks/device'
import s from './Viewports.module.css'

const chapter = chapterByPath('/viewports')!

export function ViewportsPage() {
  return (
    <Page>
      <ChapterHero chapter={chapter} />
      <Drawings />
      <OwnSceneSection />
      <CameraSection />
      <PointerSection />
      <MarginSection />
      <NextChapter chapter={chapter} />
    </Page>
  )
}

function OwnSceneSection() {
  return (
    <Section
      index="03.1"
      title="A scene of its own"
      api={['<ViewportScrollScene>', 'priority', 'hud']}
      demo={
        <div className={`${c.demo} grid`}>
          <ViewportFrame
            content={VaseScene}
            ratio={16 / 10}
            camera={{ fov: 28 }}
            className={s.wide}
            label="ViewportScrollScene · own scene, camera, lights"
          >
            <span className={`${c.tag} ${s.darkTag} t-label`}>scene · camera · lights · environment</span>
          </ViewportFrame>
          <p className={`${s.caption} t-label`}>
            <span>Rotation = scrollState.progress × 1.6π · tilt = velocity</span>
            <span className="fg-3">LatheGeometry · MeshPhysicalMaterial · Lightformers</span>
          </p>
        </div>
      }
    >
      <p>
        A ViewportScrollScene renders a separate three.js scene with its own camera into the rectangle of its element.
        Lights and environment stay inside; the rest of the page is untouched.
      </p>
      <p>
        This site renders the global scene through post-processing first, so viewports run at{' '}
        <code>priority={'{11}'}</code>, after it, with <code>hud</code> clearing depth in their rectangle.
      </p>
    </Section>
  )
}

function CameraSection() {
  const [fov, setFov] = useState(50)
  return (
    <Section
      index="03.2"
      title="Pick a lens"
      api={['camera={{ fov }}', 'orthographic']}
      demo={
        <div className={`${c.demo} grid`}>
          <div className={s.lensControls}>
            <Segmented
              label="fov"
              options={[20, 50, 90] as const}
              value={fov as 20 | 50 | 90}
              onChange={setFov}
              format={(f) => `fov ${f}`}
            />
          </div>
          <div className={s.half}>
            <ViewportFrame
              key={fov}
              content={BlocksScene}
              ratio={1}
              camera={{ fov }}
              label={`camera={{ fov: ${fov} }}`}
            >
              <span className={`${c.tag} ${s.darkTag} t-label`}>perspective · fov {fov}</span>
            </ViewportFrame>
          </div>
          <div className={s.half2}>
            <ViewportFrame content={BlocksScene} ratio={1} orthographic label="orthographic">
              <span className={`${c.tag} ${s.darkTag} t-label`}>orthographic</span>
            </ViewportFrame>
          </div>
        </div>
      }
    >
      <p>
        Each viewport gets a camera that fits its element: the rig works out the distance for a field of view, or the
        frustum for an orthographic camera, so one world unit stays the same size on screen.
      </p>
    </Section>
  )
}

function PointerSection() {
  const out = useRef<HTMLSpanElement>(null)
  // stable: a new function each render would be sent through UseCanvas again
  const onHover = useRef((name: string | null) => {
    if (out.current) {
      out.current.textContent = name ?? 'none'
      out.current.className = name ? 'accent' : 'fg-3'
    }
  }).current
  return (
    <Section
      index="03.3"
      title="Pointer events in a viewport"
      api={['eventSource', 'onPointerOver', '<OrbitControls>']}
      demo={
        <div className={`${c.demo} grid`}>
          <ViewportFrame
            content={PebbleScene}
            onHover={onHover}
            ratio={21 / 9}
            className={s.wide}
            label="pointer events · OrbitControls"
            style={{ cursor: 'grab' }}
          >
            <span className={`${c.tag} ${s.darkTag} t-label`}>
              hovered{' '}
              <span ref={out} className="fg-3">
                none
              </span>
            </span>
          </ViewportFrame>
          <p className={`${s.caption} t-label`}>
            <span>{isTouch ? 'Tap a pebble · drag sideways to orbit' : 'Click a pebble · drag to orbit'}</span>
            <span className="fg-3">Events reach the viewport through the frame element</span>
          </p>
        </div>
      }
    >
      <p>
        The canvas has <code>pointer-events: none</code>. R3F listens on the page wrapper (the <code>eventSource</code>
        ), and each viewport maps pointer coordinates into its own rectangle, so its meshes get hover and click events
        like any R3F scene.
      </p>
    </Section>
  )
}

const margins = [0, 160] as const

function MarginSection() {
  const [margin, setMargin] = useState<(typeof margins)[number]>(160)
  return (
    <Section
      index="03.4"
      title="Draw past the edge"
      api={['margin']}
      demo={
        <div className={`${s.marginDemo} grid`}>
          <div className={s.lensControls}>
            <Segmented
              label="margin"
              options={margins}
              value={margin}
              onChange={setMargin}
              format={(m) => `margin={${m}}`}
            />
          </div>
          <ViewportFrame
            content={RingScene}
            margin={margin}
            ratio={16 / 9}
            className={s.marginFrame}
            label={`margin={${margin}}`}
          >
            <span className={s.outline} aria-hidden />
          </ViewportFrame>
        </div>
      }
    >
      <p>
        A viewport is clipped to its element. <code>margin</code> grows the rectangle by that many pixels on every side
        and widens the camera to match, so the ring keeps its size and can reach outside the dashed frame.
      </p>
    </Section>
  )
}
