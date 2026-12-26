import { useMemo, useState } from 'react'

import { nextChapter, wordOf, type Chapter } from '../../data/chapters'
import { palette, wordTones } from '../../canvas/stage'
import { isTouch } from '../../hooks/device'
import { easeInOutCubic, tween } from '../../canvas/tween'
import { Link } from '../../router/Link'
import { restingWord } from '../../webgl/word/WordScene'
import { ChapterSlot } from '../ChapterSlot'
import { Word } from '../Word'
import { placeClass } from '../WordStage'
import s from './Chapter.module.css'

/**
 * The end of a chapter is the opening of the next one, in the same layout: its photo as a "next" slot and its word along
 * the bottom edge. A click carries the mesh to the hero of the next page (transition data `{ hero }`), which is where
 * it already is.
 */
export function NextChapter({ chapter }: { chapter: Chapter }) {
  const next = nextChapter(chapter.path)
  const [hovered, setHovered] = useState(false)
  const motion = useMemo(restingWord, [])
  const hover = (on: boolean) => {
    if (isTouch) return
    setHovered(on)
    tween(motion, 'turn', on ? 0.24 : 0, { duration: 0.9, ease: easeInOutCubic })
  }
  const to = next?.path ?? '/'
  // ink on the red page would drown in the dark photo of the next one
  const tone = wordTones[chapter.theme]
  const readable = chapter.theme === 'red' ? { ...tone, front: palette.paper, side: palette.ink } : tone

  return (
    <footer className={s.next}>
      <Link
        to={to}
        data={next && { hero: next.path }}
        className={s.nextLink}
        onPointerEnter={() => hover(true)}
        onPointerLeave={() => hover(false)}
        aria-label={next ? `Next chapter: ${next.title}` : 'Back to the index'}
      >
        {next && (
          <ChapterSlot
            chapter={next}
            role="next"
            hovered={hovered}
            ratio={null}
            className={s.heroImage}
            sizes="(max-width: 800px) 100vw, 50vw"
          />
        )}
        <span className={`${s.nextLabel} grid`}>
          <span className={`${s.kicker} t-label`}>
            <span className="accent">Next</span> <span>{next ? `${next.number} ${next.title}` : 'Index'}</span>{' '}
            <span className={s.arrow}>→</span>
          </span>
          <span className={`${s.summary} t-h3`}>{next?.kicker ?? 'Back to where it started.'}</span>
        </span>
        <Word {...wordOf(to)} className={placeClass} motion={motion} tone={readable} />
      </Link>
    </footer>
  )
}
