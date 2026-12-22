import { useContext, useRef, type CSSProperties, type ReactNode } from 'react'
import { useScrollRig, styles } from '@14islands/r3f-scroll-rig'
import { usePageTransition } from '@14islands/react-page-transitions'

import { aspect, images, small, srcSet } from '../data/images'
import type { Chapter } from '../data/chapters'
import { ChapterImageScene, type ChapterRole } from '../webgl/ChapterImage'
import { StageContext } from './Stage'
import s from './Figure.module.css'

type Props = {
  chapter: Chapter
  role: ChapterRole
  hovered?: boolean
  ratio?: number | null // null: sized by the class name
  sizes?: string
  className?: string
  style?: CSSProperties
  children?: ReactNode
}

/**
 * A DOM slot for a chapter's persistent image.
 *
 * Every page that shows a chapter image renders one of these. The mesh itself lives in the GlobalCanvas and survives
 * page changes (see ChapterImage.tsx): the slot only tells it which element to follow, in which role, and what the
 * page transition is doing. When a link sets `{ hero: chapter.path }` as transition data, the mesh flies from this
 * slot to the slot on the next page.
 */
export function ChapterSlot({ chapter, role, hovered, ratio, sizes = '50vw', className, style, children }: Props) {
  const el = useRef<HTMLDivElement>(null)
  const { hasSmoothScrollbar } = useScrollRig()
  const { transitionState, data } = usePageTransition()
  const pinnedTo = useContext(StageContext)
  const info = images[chapter.image]

  return (
    <div
      ref={el}
      className={[s.frame, className].filter(Boolean).join(' ')}
      style={{ aspectRatio: ratio === null ? undefined : String(ratio ?? aspect(chapter.image)), ...style }}
      data-proxy={`UseCanvas id="chapter:${chapter.path}" · ${role}`}
    >
      <img
        className={styles.hiddenWhenSmooth}
        src={small(chapter.image)}
        srcSet={srcSet(chapter.image)}
        sizes={sizes}
        alt={info.alt}
        width={info.width}
        height={info.height}
        decoding="async"
      />
      {children}
      {hasSmoothScrollbar && (
        <ChapterImageScene
          chapter={chapter}
          track={el}
          pinnedTo={pinnedTo}
          role={role}
          hovered={hovered}
          transitionState={transitionState}
          transitionData={data}
        />
      )}
    </div>
  )
}
