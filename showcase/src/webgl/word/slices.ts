// Turns two letters into one solid: seen from the front it reads as the first letter, from the side as the second.
//
// Both letters are cut into the same thin horizontal slices. At a given height the first letter is a few intervals along
// x, the second a few intervals along z. Every pair of intervals is one slab. All slabs together project to the first
// letter along z and to the second along x, for any two letters that have ink at every height.
//
// The outlines come from the browser: each letter is drawn on a 2D canvas with the page's own font, then scanned row by
// row. No font files to parse, no geometry to download.
import { InstancedBufferAttribute, InstancedBufferGeometry, BoxGeometry } from 'three'

export const WORD_FONT = '"Inter Tight Variable"'
export const WORD_WEIGHT = 700

type Run = [number, number] // from, to in em, from the letter's origin
type Glyph = {
  rows: Run[][] // from the bottom of the letter to its top
  bottom: number // em from the baseline
  top: number
  advance: number
}

const EM = 1024
const PAD = 128
const JUMP = 0.05 // em: an edge that moves more than this between two rows is a corner, not a curve

const glyphs = new Map<string, Glyph>()
let ctx: CanvasRenderingContext2D | null = null

function scan(char: string): Glyph {
  const cached = glyphs.get(char)
  if (cached) return cached
  if (!ctx) {
    const canvas = document.createElement('canvas')
    canvas.width = EM + PAD * 2
    canvas.height = EM + PAD
    ctx = canvas.getContext('2d', { willReadFrequently: true })!
  }
  const { width, height } = ctx.canvas
  ctx.clearRect(0, 0, width, height)
  ctx.font = `${WORD_WEIGHT} ${EM}px ${WORD_FONT}`
  ctx.fillText(char, PAD, EM)
  const { data } = ctx.getImageData(0, 0, width, height)
  const alpha = (x: number, y: number) => data[(y * width + x) * 4 + 3] / 255

  const rows: Run[][] = []
  let bottom = 0
  let top = 0
  for (let y = height - 1; y >= 0; y--) {
    const runs: Run[] = []
    let start = -1
    let prev = 0
    for (let x = 0; x < width; x++) {
      const a = alpha(x, y)
      // where the coverage crosses one half, between two pixel centers
      if (prev < 0.5 && a >= 0.5) start = x - 0.5 + (0.5 - prev) / (a - prev)
      if (prev >= 0.5 && a < 0.5) {
        const end = x - 0.5 + (prev - 0.5) / (prev - a)
        runs.push([(start - PAD) / EM, (end - PAD) / EM])
      }
      prev = a
    }
    if (runs.length) {
      if (!rows.length) bottom = (EM - y - 1) / EM
      top = (EM - y) / EM
      rows.push(runs)
    }
  }
  const glyph = { rows, bottom, top, advance: ctx.measureText(char).width / EM }
  glyphs.set(char, glyph)
  return glyph
}

/** Heights (0..1) where an outline has a corner: slices start and end there, so bars keep their sharp edges */
function corners({ rows }: Glyph) {
  const cuts: number[] = []
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1]
    const b = rows[i]
    const jump =
      a.length !== b.length || a.some((run, k) => Math.abs(run[0] - b[k][0]) + Math.abs(run[1] - b[k][1]) > JUMP)
    if (jump) cuts.push(i / rows.length)
  }
  return cuts
}

/** The intervals of a slice: [from, to] at its bottom and at its top, so the sides follow the curve of the letter */
function slab({ rows }: Glyph, y0: number, y1: number) {
  const at = (y: number) => rows[Math.max(0, Math.min(rows.length - 1, Math.floor(y * rows.length)))]
  const half = 0.5 / rows.length
  const low = at(y0 + half)
  const high = at(y1 - half)
  if (low.length !== high.length) return at((y0 + y1) / 2).map((r) => [r[0], r[1], r[0], r[1]])
  return low.map((r, i) => [r[0], r[1], high[i][0], high[i][1]])
}

export type LetterGeometry = {
  geometry: InstancedBufferGeometry
  slices: number
  bottom: number // of the first letter, em from the baseline
  top: number
  advance: [number, number] // both letters, em
}

const cache = new Map<string, LetterGeometry>()

/** One letter pair as an instanced box. Shapes live in instance attributes, WordMaterial places them. */
export function letterGeometry(a: string, b: string, density: number): LetterGeometry {
  const key = a + b + density
  const cached = cache.get(key)
  if (cached) return cached

  const front = scan(a)
  const side = scan(b)
  const cuts = [0, ...corners(front), ...corners(side), 1].sort((m, n) => m - n)
  const levels: number[] = []
  for (let i = 1; i < cuts.length; i++) {
    const span = cuts[i] - cuts[i - 1]
    if (span < 0.0008) continue
    const n = Math.max(1, Math.round(span * density))
    for (let k = 0; k < n; k++) levels.push(cuts[i - 1] + (span * k) / n)
  }
  levels.push(1)

  const xs: number[] = []
  const zs: number[] = []
  const ys: number[] = []
  const height = front.top - front.bottom
  for (let i = 1; i < levels.length; i++) {
    const [y0, y1] = [levels[i - 1], levels[i]]
    for (const x of slab(front, y0, y1)) {
      for (const z of slab(side, y0, y1)) {
        xs.push(...x.map((v) => v - front.advance / 2))
        zs.push(...z.map((v) => v - side.advance / 2))
        ys.push(y0 * height, y1 * height, (y0 + y1) / 2)
      }
    }
  }

  const box = new BoxGeometry(1, 1, 1)
  const geometry = new InstancedBufferGeometry()
  geometry.index = box.index
  geometry.setAttribute('position', box.attributes.position)
  geometry.setAttribute('normal', box.attributes.normal)
  geometry.setAttribute('aX', new InstancedBufferAttribute(new Float32Array(xs), 4))
  geometry.setAttribute('aZ', new InstancedBufferAttribute(new Float32Array(zs), 4))
  geometry.setAttribute('aY', new InstancedBufferAttribute(new Float32Array(ys), 3))
  geometry.instanceCount = ys.length / 3
  const result: LetterGeometry = {
    geometry,
    slices: levels.length - 1,
    bottom: front.bottom,
    top: front.top,
    advance: [front.advance, side.advance],
  }
  cache.set(key, result)
  return result
}

/** The page's display weight. The letters can't be cut before the browser has it. */
let font: Promise<unknown> | undefined
export const wordFontReady = () => (font ??= document.fonts.load(`${WORD_WEIGHT} 100px ${WORD_FONT}`, 'DOMGPU'))
