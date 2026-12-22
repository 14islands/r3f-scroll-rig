import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { usePageTransition } from '@14islands/react-page-transitions'
import { useScrollRig } from '@14islands/r3f-scroll-rig'
import { MathUtils } from 'three'

import { invalidate } from '../canvas/invalidate'
import { Stage } from './Stage'
import { useWord, WordFaces, wordClass, wordBox } from './Word'
import { Place, type StageSceneProps } from '../webgl/StageScene'
import { WordScene, restingWord, type WordMotion } from '../webgl/word/WordScene'
import { easeInOutCubic, tween } from '../canvas/tween'
import { wordTones, type Theme } from '../canvas/stage'
import { reducedMotion } from '../hooks/device'
import type { WordPair } from '../data/chapters'
import s from './WordStage.module.css'

type Props = {
  word: WordPair
  title: string // what the heading says to a screen reader
  captions: [string, string]
  theme: Theme
  length?: number
  printed?: boolean // the loader has printed this word already
  scene?: (props: StageSceneProps) => ReactNode // more meshes on the same stage
  onProgress?: (p: number, motion: WordMotion, stage: HTMLElement) => void
  onFrame?: (motion: WordMotion, delta: number) => void
  image?: Parameters<typeof useWord>[1]['image']
  children?: ReactNode
}

export const placeClass = s.place

/** The opening of a page. The word holds still for a moment and turns from its first side to its second. */
export function WordStage({
  word,
  title,
  captions,
  theme,
  length = 2.1,
  printed,
  scene,
  onProgress,
  onFrame,
  image,
  children,
}: Props) {
  const el = useRef<HTMLHeadingElement>(null)
  const motion = useMemo(() => ({ ...restingWord(), print: printed || reducedMotion ? 1 : 0 }), [])
  const { transitionState } = usePageTransition()
  const { hasSmoothScrollbar } = useScrollRig()
  const { events, scene: props } = useWord(el, {
    motion,
    image,
    tone: wordTones[theme],
    onFrame: onFrame && ((m, _, delta) => onFrame(m, delta)),
  })

  // a page that follows another one prints its word as it arrives
  useEffect(() => {
    if (motion.print < 1 && (transitionState === 'enter' || transitionState === 'entering' || !transitionState))
      tween(motion, 'print', 1, { duration: 1.5, delay: 0.35, ease: (t) => t })
  }, [transitionState, hasSmoothScrollbar])

  const progress = (p: number, stage: HTMLElement) => {
    if (onProgress) onProgress(p, motion, stage)
    else motion.turn = turnOf(p)
    invalidate()
  }

  return (
    <Stage
      length={length}
      label={`Word · ${word.front} / ${word.side}`}
      onProgress={progress}
      scene={(stage) => (
        <>
          {scene?.(stage)}
          <Place {...stage} el={el}>
            {(scale) => <WordScene {...props} el={el} scale={scale} />}
          </Place>
        </>
      )}
    >
      {children && <div className={`${s.top} grid`}>{children}</div>}
      <div className={`${s.place} ${wordBox}`}>
        <h1 ref={el} className={wordClass} style={{ ['--em' as string]: word.em }} aria-label={title} {...events}>
          <WordFaces {...word} />
        </h1>
        <p className={`${s.captions} t-label`} aria-hidden>
          <span>{captions[0]}</span>
          <span className="accent">{captions[1]}</span>
        </p>
      </div>
    </Stage>
  )
}

/** Scroll progress of a stage to the turn of its word: a short rest on both sides */
export const turnOf = (p: number, from = 0.08, to = 0.82) =>
  easeInOutCubic(MathUtils.clamp((p - from) / (to - from), 0, 1)) * 0.35 +
  MathUtils.clamp((p - from) / (to - from), 0, 1) * 0.65
