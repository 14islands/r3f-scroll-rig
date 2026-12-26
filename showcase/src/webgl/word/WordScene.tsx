import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useScrollRig, type ScrollState } from '@14islands/r3f-scroll-rig'
import { MathUtils, type ColorRepresentation, type Texture } from 'three'

import { letterGeometry, wordFontReady, WORD_FONT, WORD_WEIGHT, type LetterGeometry } from './slices'
import { LetterMaterial, wordUniforms, type WordUniforms } from './WordMaterial'
import { stage } from '../../canvas/stage'
import { sliceDensity } from '../../hooks/device'

/** What a page animates. Plain numbers, read every frame. */
export type WordMotion = {
  turn: number // 0 first word, 1 second word
  print: number // 0..1, slices in place
  spin: number // radians, on top of the turn
  tilt: number
  depth: number // 1 keeps the depth of resting slices
  explode: number
  back: number // em, away from the viewer
}
export const restingWord = (): WordMotion => ({ turn: 0, print: 1, spin: 0, tilt: 0, depth: 0, explode: 0, back: 0 })

export type WordTone = { front?: ColorRepresentation; side?: ColorRepresentation; cap?: ColorRepresentation }
export type WordPointer = { x: number; y: number; over: boolean }

type Props = {
  el: RefObject<HTMLElement | null>
  scale: ArrayLike<number>
  scrollState?: ScrollState
  motion: WordMotion
  tone?: WordTone
  pointer?: WordPointer
  sweep?: number
  image?: Texture // drawn across the second word
  onFrame?: (motion: WordMotion, scrollState: ScrollState | undefined, delta: number) => void
}

type Letter = LetterGeometry & { x: number; y: number; shift: number; index: number }
type Layout = { letters: Letter[]; size: number; width: number; height: number }

const range = typeof document === 'undefined' ? null : document.createRange()

/** Where the browser put every letter of both words, relative to the center of the element */
function measure(el: HTMLElement): Layout | null {
  const faces = el.querySelectorAll<HTMLElement>('[data-face]')
  const [a, b] = [faces[0]?.firstChild as Text, faces[1]?.firstChild as Text]
  if (!a || !b || !range) return null
  const root = el.getBoundingClientRect()
  const size = parseFloat(getComputedStyle(faces[0]).fontSize)
  if (!root.width || !size) return null

  const ctx = document.createElement('canvas').getContext('2d')!
  ctx.font = `${WORD_WEIGHT} 100px ${WORD_FONT}`
  const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = ctx.measureText('H')
  const box = (text: Text, i: number) => {
    range.setStart(text, i)
    range.setEnd(text, i + 1)
    return range.getBoundingClientRect()
  }

  const letters = Array.from(a.data, (char, i): Letter => {
    const shape = letterGeometry(char, b.data[i], sliceDensity)
    const ra = box(a, i)
    const rb = box(b, i)
    const x = ra.left - root.left + (shape.advance[0] * size) / 2 - root.width / 2
    const turned = rb.left - root.left + (shape.advance[1] * size) / 2 - root.width / 2
    const baseline = ra.top - root.top + (ra.height * ascent) / (ascent + descent)
    return {
      ...shape,
      x,
      y: root.height / 2 - baseline + shape.bottom * size,
      shift: (turned - x) / size,
      index: a.length > 1 ? i / (a.length - 1) : 0,
    }
  })
  return { letters, size, width: root.width, height: letters[0].top - letters[0].bottom }
}

/**
 * The WebGL half of <Word>. Sits in the group of a ScrollScene (or a Stage) that is centered on the element, and lines
 * up with the DOM text letter by letter: at rest it covers it exactly.
 */
export function WordScene({ el, scale, scrollState, motion, tone, pointer, sweep = 1.1, image, onFrame }: Props) {
  const { scaleMultiplier: unit, requestRender } = useScrollRig()
  const invalidate = useThree((s) => s.invalidate)
  const [layout, setLayout] = useState<Layout | null>(null)
  const uniforms = useMemo<WordUniforms>(wordUniforms, [])

  // again when the element was resized (`scale` is new)
  useLayoutEffect(() => {
    let stale = false
    wordFontReady().then(() => {
      if (!stale && el.current) setLayout(measure(el.current))
    })
    return () => {
      stale = true
    }
  }, [scale])

  const materials = useMemo(() => layout?.letters.map(() => new LetterMaterial(uniforms)), [layout, uniforms])
  useEffect(() => () => materials?.forEach((m) => m.dispose()), [materials])

  useLayoutEffect(() => {
    if (!layout || !materials) return
    materials.forEach((m, i) => {
      const letter = layout.letters[i]
      m.uniforms.uShift.value = letter.shift
      m.uniforms.uIndex.value = letter.index
      m.uniforms.uHeight.value = letter.top - letter.bottom
      m.uniforms.uLetter.value = letter.x / layout.size
      const w = layout.width / layout.size
      m.uniforms.uMapRect.value = [-w / 2, 0, w, layout.height]
    })
    invalidate()
  }, [layout, materials])

  useLayoutEffect(() => {
    if (tone?.front) uniforms.uFront.value.set(tone.front)
    if (tone?.side) uniforms.uSide.value.set(tone.side)
    if (tone?.cap) uniforms.uCap.value.set(tone.cap)
    uniforms.uSweep.value = sweep
    uniforms.uMap.value = image ?? null
    uniforms.uMapMix.value = image ? 1 : 0
    const source = image?.image as { width: number; height: number } | undefined
    if (source) uniforms.uMapAspect.value = source.width / source.height
    invalidate()
  }, [tone?.front, tone?.side, tone?.cap, sweep, image])

  const eased = useRef({ x: 0, y: 0 }).current
  useFrame((state, delta) => {
    if (!layout || !materials) return
    onFrame?.(motion, scrollState, delta)
    uniforms.uTurn.value = motion.turn
    // a page that hands its image over takes its words apart
    uniforms.uPrint.value = Math.min(motion.print, stage.pageOpacity)
    uniforms.uSpin.value = motion.spin
    uniforms.uTilt.value = motion.tilt
    uniforms.uDepth.value = motion.depth
    uniforms.uExplode.value = motion.explode
    uniforms.uBack.value = motion.back

    // slices swing out under the pointer
    if (pointer) {
      const dt = Math.min(delta, 1 / 30)
      const poke = uniforms.uPoke
      if (poke.value < 0.01) Object.assign(eased, { x: pointer.x, y: pointer.y })
      eased.x = MathUtils.damp(eased.x, pointer.x, 12, dt)
      eased.y = MathUtils.damp(eased.y, pointer.y, 12, dt)
      poke.value = MathUtils.damp(poke.value, pointer.over ? 1 : 0, pointer.over ? 7 : 4, dt)
      if (!pointer.over && poke.value < 0.002) poke.value = 0
      const settled = Math.abs(eased.x - pointer.x) + Math.abs(eased.y - pointer.y) < 0.2
      if ((pointer.over && (poke.value < 0.995 || !settled)) || (!pointer.over && poke.value > 0)) state.invalidate()
      materials.forEach((m, i) => {
        const letter = layout.letters[i]
        m.uniforms.uPointer.value.set((eased.x - letter.x) / layout.size, (eased.y - letter.y) / layout.size)
      })
    }
    requestRender()
  })

  if (!layout || !materials) return null
  return (
    <>
      {layout.letters.map((letter, i) => (
        <mesh
          key={i}
          geometry={letter.geometry}
          material={materials[i]}
          position={[letter.x * unit, letter.y * unit, 0]}
          scale={layout.size * unit}
          renderOrder={2}
          frustumCulled={false}
          dispose={null}
        />
      ))}
    </>
  )
}
