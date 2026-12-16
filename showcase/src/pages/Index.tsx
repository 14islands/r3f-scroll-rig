import { useState } from 'react'

import { Page } from '../components/chapter/Page'
import { Lines } from '../components/chapter/Lines'
import { ChapterSlot } from '../components/ChapterSlot'
import { Figure } from '../components/Figure'
import { chapters, type Chapter } from '../data/chapters'
import { imageList } from '../data/images'
import { Link } from '../router/Link'
import s from './Index.module.css'

const principles = [
  {
    title: 'The DOM is the layout',
    text: 'Every mesh follows an element. CSS decides where things go, at every breakpoint, and the canvas draws there.',
  },
  {
    title: 'One canvas',
    text: 'A single fixed WebGL context for the whole site. Pages tunnel meshes into it and take them back out.',
  },
  {
    title: 'Frames on demand',
    text: 'Nothing renders while nothing moves. Scrolling, tweens and pointer events ask for the frames they need.',
  },
  {
    title: 'HTML first',
    text: 'Without WebGL the page is a page: images, text and native scrolling. Switch it off in the header.',
  },
]

export function IndexPage() {
  const credits = [...new Set(imageList.map((i) => i.credit))]
  return (
    <Page>
      <section className={`${s.hero} grid`}>
        <p className={`${s.meta} t-label`}>
          <Lines>
            <span>@14islands/r3f-scroll-rig</span>
            <span className="fg-3">9.0 · develop</span>
          </Lines>
        </p>
        <p className={`${s.metaRight} t-label`}>
          <Lines>
            <span>A specimen in six chapters</span>
            <span className="fg-3">Scroll to begin</span>
          </Lines>
        </p>
        <h1 className={s.wordmark} aria-label="Scroll Rig">
          <span className={`reveal t-display ${s.w1}`} aria-hidden>
            <span style={{ ['--i' as string]: 1 }}>Scroll</span>
          </span>
          <span className={`reveal t-display ${s.w2}`} aria-hidden>
            <span style={{ ['--i' as string]: 2 }}>Rig</span>
          </span>
        </h1>
        <p className={`${s.intro} t-lead`}>
          <Lines start={3}>
            Three.js meshes in step with DOM elements and a smooth scrollbar. Every part of the library, running on this
            page.
          </Lines>
        </p>
        <Figure
          image="oslo-white"
          ratio={2.1}
          className={s.heroImage}
          sizes="100vw"
          revealMode="dissolve"
          parallax={0.22}
          zoom={0.04}
          caption={
            <>
              <span>ScrollScene · ImageMaterial · dissolve reveal</span>
              <span className="fg-3">Oslo, photo Daniel Tafjord</span>
            </>
          }
        />
      </section>

      <section className={s.contents}>
        <div className={`${s.contentsHead} grid`}>
          <p className="t-label">
            <span className="accent">Contents</span>
          </p>
          <h2 className={`${s.contentsTitle} t-h2`}>Six chapters, one canvas.</h2>
          <p className={`${s.contentsText} t-body`}>
            The thumbnails are persistent meshes. Open a chapter and its image flies to the next page instead of loading
            again.
          </p>
        </div>
        <ol className={s.list}>
          {chapters.map((c) => (
            <ChapterRow key={c.path} chapter={c} />
          ))}
        </ol>
      </section>

      <section className={`${s.principles} grid`}>
        {principles.map((p, i) => (
          <div key={p.title} className={s.principle}>
            <p className="t-label accent">{String(i + 1).padStart(2, '0')}</p>
            <h3 className="t-h3">{p.title}</h3>
            <p className="t-small">{p.text}</p>
          </div>
        ))}
      </section>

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

function ChapterRow({ chapter }: { chapter: Chapter }) {
  const [hovered, setHovered] = useState(false)
  return (
    <li className={s.row}>
      <Link
        to={chapter.path}
        data={{ hero: chapter.path }}
        className={`${s.rowLink} grid`}
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        onFocus={() => setHovered(true)}
        onBlur={() => setHovered(false)}
      >
        <span className={`${s.num} t-label`}>{chapter.number}</span>
        <span className={`${s.title} t-h2`}>{chapter.title}</span>
        <span className={`${s.kicker} t-label`}>
          <span>{chapter.kicker}</span>
          <span className="fg-3">{chapter.summary}</span>
        </span>
        <ChapterSlot chapter={chapter} role="thumb" hovered={hovered} ratio={4 / 3} className={s.thumb} sizes="34vw" />
      </Link>
    </li>
  )
}
