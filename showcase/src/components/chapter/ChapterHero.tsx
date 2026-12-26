import type { ComponentProps } from 'react'

import type { Chapter } from '../../data/chapters'
import { useUI } from '../../hooks/useUI'
import { ChapterSlot } from '../ChapterSlot'
import { WordStage } from '../WordStage'
import { Lines } from './Lines'
import s from './Chapter.module.css'

type Props = { chapter: Chapter } & Partial<
  Pick<ComponentProps<typeof WordStage>, 'onProgress' | 'onFrame' | 'image' | 'length'>
>

// the loader prints the word of the page the visit starts on
let first = true

/** The opening of a chapter: its word in front of its photo, the persistent chapter mesh in the "hero" role */
export function ChapterHero({ chapter, ...stage }: Props) {
  const printed = useUI((s) => s.enhanced) && first
  first = false
  return (
    <WordStage
      word={chapter.word}
      title={chapter.title}
      captions={chapter.captions}
      theme={chapter.theme}
      printed={printed}
      {...stage}
    >
      <ChapterSlot
        chapter={chapter}
        role="hero"
        ratio={null}
        className={s.heroImage}
        sizes="(max-width: 800px) 100vw, 50vw"
      />
      <p className={`${s.kicker} t-label`}>
        <Lines>
          <span>
            <span className="accent">{chapter.number}</span> <span>{chapter.title}</span>
          </span>
          <span className="fg-3">{chapter.kicker}</span>
        </Lines>
      </p>
      <p className={`${s.summary} t-h3`}>
        <Lines start={2}>{chapter.summary}</Lines>
      </p>
    </WordStage>
  )
}
