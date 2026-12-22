import { useEffect, useRef, useState, type RefObject } from 'react'
import { UseCanvas, useScrollRig, styles } from '@14islands/r3f-scroll-rig'
import type { ScrollState } from '@14islands/r3f-scroll-rig'

import { Page } from '../components/chapter/Page'
import { ChapterHero } from '../components/chapter/ChapterHero'
import { NextChapter } from '../components/chapter/NextChapter'
import { Section } from '../components/chapter/Section'
import { Figure } from '../components/Figure'
import { TextScene } from '../webgl/TextScene'
import type { ImageMaterial } from '../webgl/ImageMaterial'
import type { ImageSettings } from '../webgl/ImagePlane'
import type { ImageId } from '../data/images'
import { Paper } from './materials/Paper'
import { chapterByPath } from '../data/chapters'
import c from '../components/chapter/Chapter.module.css'
import { isTouch } from '../hooks/device'
import s from './Materials.module.css'

const chapter = chapterByPath('/materials')!

export function MaterialsPage() {
  return (
    <Page>
      <ChapterHero chapter={chapter} />
      <Paper />
      <TextureSection />
      <SpecimenSection />
      <ParallaxSection />
      <TextSection />
      <NextChapter chapter={chapter} />
    </Page>
  )
}

/* 02.1 useImageAsTexture ----------------------------------------------------------------------------------------- */

function TextureSection() {
  const frame = useRef<HTMLDivElement>(null)
  const [info, setInfo] = useState({ src: '…', natural: '…', css: '…' })

  useEffect(() => {
    const img = frame.current?.querySelector('img')
    if (!img) return
    const read = () =>
      setInfo({
        src: img.currentSrc.split('/').pop() || '…',
        natural: img.naturalWidth ? `${img.naturalWidth} × ${img.naturalHeight}` : '…',
        css: `${Math.round(img.clientWidth || frame.current!.clientWidth)} × ${Math.round(frame.current!.clientHeight)}`,
      })
    read()
    img.addEventListener('load', read)
    window.addEventListener('resize', read)
    return () => {
      img.removeEventListener('load', read)
      window.removeEventListener('resize', read)
    }
  }, [])

  return (
    <Section
      index="02.1"
      title="The browser picks the file"
      api={['useImageAsTexture(imgRef)', 'srcset', 'sizes']}
      demo={
        <div className={`${c.demo} grid`}>
          <div className={s.texInfo}>
            <dl className={`${c.readout} t-label`}>
              <dt>img.currentSrc</dt>
              <dd className="accent">{info.src}</dd>
              <dt>decoded</dt>
              <dd>{info.natural}</dd>
              <dt>frame (css px)</dt>
              <dd>{info.css}</dd>
              <dt>devicePixelRatio</dt>
              <dd>{window.devicePixelRatio}</dd>
              <dt>srcset</dt>
              <dd>800w, 1600w</dd>
            </dl>
            <p className="t-small">
              Resize the window: when the browser switches files, the texture follows. The texture loads the same URL as
              the <code>&lt;img&gt;</code>, so it comes from the browser cache.
            </p>
          </div>
          <Figure
            image="concrete-geometric"
            frameRef={frame}
            className={s.texFigure}
            sizes="(max-width: 800px) 100vw, 40vw"
            label="useImageAsTexture(img)"
            revealMode="dissolve"
          />
        </div>
      }
    >
      <p>
        The <code>&lt;img&gt;</code> loads as it would without WebGL, responsive and with alt text. useImageAsTexture
        suspends until it has loaded, then uploads <code>img.currentSrc</code>. Where the browser supports it, an
        ImageBitmap does the decoding off the main thread.
      </p>
    </Section>
  )
}

/* 02.2 Shader specimens ------------------------------------------------------------------------------------------ */

type Probe = (u: ImageMaterial['uniforms'], state: ScrollState) => string

type Spec = {
  key: string
  name: string
  image: ImageId
  code: string
  settings: ImageSettings
  probe: Probe
  note: string
}

const fmt = (n: number) => (n >= 0 ? '+' : '−') + Math.abs(n).toFixed(3)

const specs: Spec[] = [
  {
    key: 'A',
    name: 'Dissolve, bound to scroll',
    image: 'pine-hillside',
    code: 'revealMode="dissolve" revealOn="scroll"',
    settings: { revealMode: 'dissolve', revealOn: 'scroll', parallax: 0.1 },
    probe: (u) => `uReveal ${u.uReveal.value.toFixed(3)}`,
    note: 'Fractal noise eats the image away as it leaves, and gives it back as it returns.',
  },
  {
    key: 'B',
    name: 'Velocity bend & split',
    image: 'seashore-gray',
    code: 'bend={0.16} split={0.02}',
    settings: { bend: 0.16, split: 0.02, parallax: 0.14 },
    probe: (u) => `uVelocity ${fmt(u.uVelocity.value)}`,
    note: 'Damped scroll velocity bends the plane in clip space and pulls the channels apart.',
  },
  {
    key: 'C',
    name: 'Pointer ripple',
    image: 'pine-aerial',
    code: 'ripple={1}',
    settings: { ripple: 1, parallax: 0.08 },
    probe: (u) =>
      `uHover ${u.uHover.value.toFixed(2)} · uv ${u.uMouse.value.x.toFixed(2)}, ${u.uMouse.value.y.toFixed(2)}`,
    note: 'Pointer events reach the mesh through the eventSource. ' + (isTouch ? 'Tap it.' : 'Move over it.'),
  },
  {
    key: 'D',
    name: 'Two-colour grade',
    image: 'blacksand-mountains',
    code: 'grade={value}',
    settings: { parallax: 0.1 },
    probe: (u) => `uGrade ${u.uGrade.value.toFixed(2)}`,
    note: 'Luminance mapped between the ink and paper of the page. The slider tunnels through UseCanvas.',
  },
]

function SpecimenSection() {
  return (
    <Section
      index="02.2"
      title="Four uniforms, one material"
      api={['ShaderMaterial', 'onFrame(material, scrollState)']}
      demo={
        <div className={`${s.specs} grid`}>
          {specs.map((spec) => (
            <Specimen key={spec.key} spec={spec} />
          ))}
        </div>
      }
    >
      <p>
        Every image here shares one ShaderMaterial. The rig supplies the inputs: the element's size, its scroll
        progress, the scrollbar's velocity. Each specimen turns up one effect and prints the uniform it drives.
      </p>
    </Section>
  )
}

function Specimen({ spec }: { spec: Spec }) {
  const out = useRef<HTMLSpanElement>(null)
  const [grade, setGrade] = useState(0.85)
  // a stable callback: a new function every render would re-send the props through UseCanvas
  const onFrame = useRef((m: ImageMaterial, state: ScrollState) => {
    if (out.current) out.current.textContent = spec.probe(m.uniforms, state)
  }).current

  const settings = spec.key === 'D' ? { ...spec.settings, grade } : spec.settings
  return (
    <figure className={s.spec}>
      <p className={`${s.specHead} t-label`}>
        <span className="accent">{spec.key}</span>
        <span>{spec.name}</span>
      </p>
      <Figure
        image={spec.image}
        ratio={4 / 5}
        sizes="(max-width: 800px) 100vw, 25vw"
        label={spec.code}
        onFrame={onFrame}
        {...settings}
      >
        <span className={`${c.tag} t-label`} ref={out}>
          –
        </span>
      </Figure>
      <p className={`${s.specCode} t-label`}>
        <code>{spec.code}</code>
      </p>
      {spec.key === 'D' && (
        <label className={`${s.slider} t-label`}>
          <span className="fg-3">grade</span>
          <input type="range" min={0} max={1} step={0.01} value={grade} onChange={(e) => setGrade(+e.target.value)} />
          <span>{grade.toFixed(2)}</span>
        </label>
      )}
      <p className="t-small">{spec.note}</p>
    </figure>
  )
}

/* 02.3 ParallaxScrollScene --------------------------------------------------------------------------------------- */

const speeds = [
  { speed: 0.9, image: 'dining-chairs' as ImageId },
  { speed: 1, image: 'concrete-shadows' as ImageId },
  { speed: 1.12, image: 'arch-lines' as ImageId },
]

function ParallaxSection() {
  return (
    <Section
      index="02.3"
      title="Depth from speed"
      api={['<ParallaxScrollScene speed>', 'powerups']}
      demo={
        <div className={`${s.parallax} grid`}>
          {speeds.map(({ speed, image }) => (
            <Figure
              key={speed}
              image={image}
              ratio={3 / 4}
              speed={speed}
              parallax={0}
              sizes="(max-width: 800px) 100vw, 30vw"
              label={`ParallaxScrollScene speed={${speed}}`}
              className={s.parallaxItem}
              caption={
                <>
                  <span>speed {speed.toFixed(2)}</span>
                  <span className="fg-3">{speed === 1 ? 'in step' : speed < 1 ? 'slower' : 'faster'}</span>
                </>
              }
            />
          ))}
        </div>
      }
    >
      <p>
        From <code>@14islands/r3f-scroll-rig/powerups</code>. A ScrollScene that moves its mesh faster or slower than
        the element. At 1 it stays in place; the DOM frames don't move at all.
      </p>
    </Section>
  )
}

/* 02.4 WebGLText ------------------------------------------------------------------------------------------------- */

function TextSection() {
  const heading = useRef<HTMLHeadingElement>(null)
  const { hasSmoothScrollbar } = useScrollRig()
  return (
    <Section
      index="02.4"
      title="Type in the canvas"
      api={['<WebGLText el={ref}>', 'styles.transparentColorWhenSmooth']}
      demo={
        <div className={`${s.text} grid`}>
          <h3
            ref={heading}
            className={`${s.textHeading} t-h1 ${styles.transparentColorWhenSmooth}`}
            data-proxy="WebGLText el={ref}"
          >
            Letters bend when the page moves fast.
          </h3>
          {hasSmoothScrollbar && (
            <UseCanvas>
              <TextScene track={heading as RefObject<HTMLElement>} />
            </UseCanvas>
          )}
          <p className={`${s.textNote} t-label fg-3`}>
            troika-three-text · Inter Tight Medium · curveRadius ∝ 1 / velocity
          </p>
        </div>
      }
    >
      <p>
        WebGLText reads the heading's computed style and draws it with signed distance fields. The DOM text stays
        selectable and readable by screen readers; its colour goes transparent while the canvas runs.
      </p>
    </Section>
  )
}
