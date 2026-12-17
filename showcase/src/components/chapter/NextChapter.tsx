import { useState } from 'react'

import { chapters, nextChapter, type Chapter } from '../../data/chapters'
import { Link } from '../../router/Link'
import { ChapterSlot } from '../ChapterSlot'
import s from './Chapter.module.css'

/**
 * The end of a chapter. The next chapter's image waits here as a "next" slot: clicking it carries the mesh to the
 * hero of the next page (transition data `{ hero }`), so the two pages share one image across the change.
 */
export function NextChapter({ chapter }: { chapter: Chapter }) {
  const next = nextChapter(chapter.path)
  const [hovered, setHovered] = useState(false)

  if (!next) {
    return (
      <footer className={`${s.next} grid`}>
        <p className={`${s.nextLabel} t-label`}>
          <span className="accent">End</span> <span className="fg-3">/ {chapters.length} chapters</span>
        </p>
        <Link to="/" className={`${s.nextTitle} t-h1`}>
          Back to the index <span className={s.arrow}>↗</span>
        </Link>
      </footer>
    )
  }

  return (
    <footer className={`${s.next} grid`}>
      <p className={`${s.nextLabel} t-label`}>
        <span className="accent">Next</span> <span className="fg-3">Chapter {next.number}</span>
      </p>
      <Link
        to={next.path}
        data={{ hero: next.path }}
        className={s.nextLink}
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
      >
        <span className={`${s.nextTitle} t-h1`}>
          {next.title} <span className={s.arrow}>→</span>
        </span>
        <span className={`${s.nextKicker} t-label fg-3`}>{next.kicker}</span>
        <ChapterSlot
          chapter={next}
          role="next"
          hovered={hovered}
          ratio={16 / 10}
          className={s.nextImage}
          sizes="50vw"
        />
      </Link>
    </footer>
  )
}
