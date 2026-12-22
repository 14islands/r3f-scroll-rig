import { useMemo, useState } from 'react'

import { Page } from '../components/chapter/Page'
import { Lines } from '../components/chapter/Lines'
import { ChapterSlot } from '../components/ChapterSlot'
import { WordStage, turnOf } from '../components/WordStage'
import { Word } from '../components/Word'
import { Layers } from './index/Layers'
import { chapters, indexWord, type Chapter } from '../data/chapters'
import { imageList } from '../data/images'
import { tween, easeInOutCubic } from '../canvas/tween'
import { restingWord, type WordMotion } from '../webgl/word/WordScene'
import { isTouch } from '../hooks/device'
import { useUI } from '../hooks/useUI'
import { Link } from '../router/Link'
import s from './Index.module.css'

const range = (v: number, a: number, b: number) => Math.min(1, Math.max(0, (v - a) / (b - a)))

/** DOM turns to GPU, then the solid comes apart into the slices it was printed from */
const opening = (p: number, motion: WordMotion, stage: HTMLElement) => {
  motion.turn = turnOf(p, 0.04, 0.56)
  const apart = easeInOutCubic(range(p, 0.64, 1))
  motion.explode = apart
  motion.depth = range(apart, 0, 0.12)
  motion.tilt = apart * 0.5
  motion.back = apart * 1.1
  stage.style.setProperty('--quiet', String(1 - range(apart, 0.02, 0.2)))
}

export function IndexPage() {
  const credits = [...new Set(imageList.map((i) => i.credit))]
  return (
    <Page>
      <WordStage
        word={indexWord}
        title="Scroll Rig"
        captions={['Real text, set in CSS', 'The same letters, turned 90°']}
        theme="light"
        length={3.4}
        printed
        onProgress={opening}
      >
        <p className={`${s.intro} t-h3`}>
          <Lines>Three.js meshes that follow DOM elements and a smooth scrollbar.</Lines>
        </p>
        <p className={`${s.meta} t-label`}>
          <Lines start={1}>
            <span>@14islands/r3f-scroll-rig</span>
            <span className="fg-3">9.0 · develop</span>
          </Lines>
        </p>
        <p className={`${s.metaRight} t-label`}>
          <Lines start={2}>
            <span>Six chapters</span>
            <span className="fg-3">Scroll</span>
          </Lines>
        </p>
      </WordStage>

      <Layers />

      <section className={s.contents}>
        <ol className={s.list}>
          {chapters.map((c) => (
            <ChapterRow key={c.path} chapter={c} />
          ))}
        </ol>
      </section>

      <Plain />

      <footer className={`${s.colophon} grid t-label`}>
        <div className={s.colA}>
          <p className="fg-3">Colophon</p>
          <p>Inter Tight & Geist Mono</p>
          <p>
            Built with <a href="https://github.com/14islands/r3f-scroll-rig">r3f-scroll-rig</a>, React Three Fiber,
            Lenis, postprocessing
          </p>
        </div>
        <div className={s.colB}>
          <p className="fg-3">Photography · Unsplash</p>
          <p>{credits.join(', ')}</p>
        </div>
        <div className={s.colC}>
          <p className="fg-3">14islands</p>
          <p>Stockholm · Reykjavík</p>
        </div>
      </footer>
    </Page>
  )
}

/** A chapter: its word turns over and its photo gets its colour on hover. On touch, scrolling past turns it. */
function ChapterRow({ chapter }: { chapter: Chapter }) {
  const [hovered, setHovered] = useState(false)
  const motion = useMemo(restingWord, [])
  const hover = (on: boolean) => {
    if (isTouch) return
    setHovered(on)
    tween(motion, 'turn', on ? 1 : 0, { duration: 1.1, ease: easeInOutCubic })
  }
  return (
    <li className={s.row}>
      <Link
        to={chapter.path}
        data={{ hero: chapter.path }}
        className={`${s.rowLink} grid`}
        onPointerEnter={() => hover(true)}
        onPointerLeave={() => hover(false)}
        onFocus={() => hover(true)}
        onBlur={() => hover(false)}
      >
        <span className={`${s.about} t-label`}>
          <span className={s.num}>{chapter.number}</span>
          <span className="t-h3">{chapter.title}</span>
          <span className="fg-3">{chapter.features.join(', ')}</span>
        </span>
        <Word
          as="div"
          {...chapter.word}
          className={s.word}
          motion={motion}
          onFrame={(m, scroll) => {
            if (isTouch) m.turn = turnOf(scroll!.progress, 0.38, 0.66)
          }}
        />
        <ChapterSlot chapter={chapter} role="thumb" hovered={hovered} ratio={4 / 3} className={s.thumb} sizes="34vw" />
      </Link>
    </li>
  )
}

/** The rig is an enhancement: the switch in the header, with a sentence next to it */
function Plain() {
  const { enhanced, set } = useUI()
  return (
    <section className={`${s.plain} grid`}>
      <h2 className={`${s.plainTitle} t-h1`}>{enhanced ? 'Take the canvas away.' : 'Still a page.'}</h2>
      <div className={s.plainText}>
        <p className="t-body">
          Without WebGL the photos are images, the words are text and the browser scrolls. Every page in here works that
          way. This button turns the canvas and Lenis off, the same as the switch in the header.
        </p>
        <button className={`${s.switch} t-h3`} onClick={() => set({ enhanced: !enhanced })} aria-pressed={!enhanced}>
          <span className={s.led} data-on={enhanced} />
          {enhanced ? 'WebGL is on' : 'WebGL is off'}
        </button>
      </div>
    </section>
  )
}
