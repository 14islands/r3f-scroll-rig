import { useMemo, useRef, type CSSProperties, type RefObject } from 'react'
import { ScrollScene, UseCanvas, useScrollRig, styles, type ScrollState } from '@14islands/r3f-scroll-rig'
import type { Texture } from 'three'

import { invalidate } from '../canvas/invalidate'
import { WordScene, restingWord, type WordMotion, type WordPointer, type WordTone } from '../webgl/word/WordScene'
import { isTouch } from '../hooks/device'
import type { WordPair } from '../data/chapters'
import s from './Word.module.css'

type Props = WordPair & {
  className?: string
  style?: CSSProperties
  as?: 'p' | 'h1' | 'div'
  tone?: WordTone
  sweep?: number
  motion?: WordMotion
  image?: Texture
  onFrame?: (motion: WordMotion, scrollState: ScrollState | undefined, delta: number) => void
  label?: string
}

/**
 * A word with a second side. The DOM holds both: the first as real text (transparent while the canvas draws it), the
 * second hidden, to measure where its letters go. The canvas draws one solid per letter pair on top.
 */
export function Word({ className, style, as: Tag = 'p', label, ...props }: Props) {
  const el = useRef<HTMLElement>(null)
  const { hasSmoothScrollbar } = useScrollRig()
  const word = useWord(el, props)
  return (
    <div className={[s.box, className].filter(Boolean).join(' ')} style={style}>
      <Tag
        ref={el as any}
        className={s.word}
        style={{ ['--em' as string]: props.em }}
        data-proxy={label ?? `ScrollScene · ${props.front} / ${props.side}`}
        {...word.events}
      >
        <WordFaces {...props} />
      </Tag>
      {hasSmoothScrollbar && (
        <UseCanvas {...word.scene}>
          <TrackedWord track={el as RefObject<HTMLElement>} />
        </UseCanvas>
      )}
    </div>
  )
}

export function WordFaces({ front, side }: WordPair) {
  return (
    <>
      <span data-face="front" className={styles.transparentColorWhenSmooth}>
        {front}
      </span>
      <span data-face="side" className={s.side} aria-hidden>
        {side}
      </span>
    </>
  )
}
export const wordClass = s.word
export const wordBox = s.box

/** Pointer handling and the props for the scene, shared by <Word> and the stages that place a word themselves */
export function useWord(el: RefObject<HTMLElement | null>, { motion, tone, sweep, image, onFrame }: Partial<Props>) {
  const own = useMemo(restingWord, [])
  const pointer = useRef<WordPointer>({ x: 0, y: 0, over: false }).current
  const events = isTouch
    ? {}
    : {
        onPointerMove: (e: React.PointerEvent) => {
          const r = el.current!.getBoundingClientRect()
          pointer.x = e.clientX - r.left - r.width / 2
          pointer.y = r.height / 2 - (e.clientY - r.top)
          pointer.over = true
          invalidate()
        },
        onPointerLeave: () => {
          pointer.over = false
          invalidate()
        },
      }
  return { events, scene: { motion: motion ?? own, tone, sweep, image, onFrame, pointer } }
}

function TrackedWord({ track, ...props }: any) {
  return (
    <ScrollScene track={track} inViewportMargin="30%">
      {({ scale, scrollState }) => <WordScene {...props} el={track} scale={scale} scrollState={scrollState} />}
    </ScrollScene>
  )
}
