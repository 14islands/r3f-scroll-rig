import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RedFormat } from 'three/webgpu'

/** Distances are kept up to this far from a letter, in px */
export const REACH = 28

export type Shape = 'letters' | 'lines' | 'box'

/**
 * The text of an element as a signed distance field: px to the nearest letter, negative inside of it.
 *
 * The browser has done the layout. Every character is drawn where a Range says it is, so line breaks, kerning and
 * letter-spacing are the ones on the page.
 *
 * Small text would be unreadable with sand between its letters: there every line is a solid block, or the whole element.
 */
export function measureSolid(element: HTMLElement, scale: number, shape: Shape) {
  const box = element.getBoundingClientRect()
  const width = Math.ceil((box.width + REACH * 2) * scale)
  const height = Math.ceil((box.height + REACH * 2) * scale)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.scale(scale, scale)
  ctx.translate(REACH - box.left, REACH - box.top)

  const block = ({ left, top, width, height }: DOMRect) => {
    ctx.beginPath()
    ctx.roundRect(left - 9, top - 3, width + 18, height + 6, 9)
    ctx.fill()
  }
  if (shape === 'box') block(box)

  const range = document.createRange()
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  while (shape !== 'box' && walker.nextNode()) {
    const node = walker.currentNode as Text
    if (shape === 'lines') {
      range.selectNodeContents(node)
      Array.from(range.getClientRects(), block)
      continue
    }
    const style = getComputedStyle(node.parentElement!)
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = ctx.measureText('H')
    const upper = style.textTransform === 'uppercase'
    let index = 0
    for (const char of node.data) {
      range.setStart(node, index)
      range.setEnd(node, (index += char.length))
      if (!char.trim()) continue
      const rect = range.getBoundingClientRect()
      const baseline = rect.top + (rect.height - ascent - descent) / 2 + ascent
      ctx.fillText(upper ? char.toUpperCase() : char, rect.left, baseline)
    }
  }
  return distanceField(ctx.getImageData(0, 0, width, height), scale)
}

const FAR = 1e20

// Felzenszwalb & Huttenlocher, with the coverage of antialiased pixels for sub pixel edges (as in Mapbox' tiny-sdf)
function distanceField({ data, width, height }: ImageData, scale: number) {
  const outer = new Float64Array(width * height).fill(FAR)
  const inner = new Float64Array(width * height)
  for (let i = 0; i < outer.length; i++) {
    const alpha = data[i * 4 + 3] / 255
    if (!alpha) continue
    const d = 0.5 - alpha
    outer[i] = alpha === 1 ? 0 : Math.max(0, d) ** 2
    inner[i] = alpha === 1 ? FAR : Math.max(0, -d) ** 2
  }
  transform(outer, width, height)
  transform(inner, width, height)
  const values = new Uint16Array(width * height)
  for (let i = 0; i < values.length; i++) {
    const distance = (Math.sqrt(outer[i]) - Math.sqrt(inner[i])) / scale
    values[i] = DataUtils.toHalfFloat(Math.max(-REACH * 2, Math.min(REACH, distance)))
  }
  const texture = new DataTexture(values, width, height, RedFormat, HalfFloatType)
  texture.minFilter = texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

function transform(grid: Float64Array, width: number, height: number) {
  const size = Math.max(width, height)
  const f = new Float64Array(size)
  const z = new Float64Array(size + 1)
  const v = new Uint32Array(size)
  for (let x = 0; x < width; x++) transform1d(grid, x, width, height, f, v, z)
  for (let y = 0; y < height; y++) transform1d(grid, y * width, 1, width, f, v, z)
}

function transform1d(
  grid: Float64Array,
  offset: number,
  stride: number,
  length: number,
  f: Float64Array,
  v: Uint32Array,
  z: Float64Array
) {
  v[0] = 0
  z[0] = -FAR
  z[1] = FAR
  f[0] = grid[offset]
  for (let q = 1, k = 0, s = 0; q < length; q++) {
    f[q] = grid[offset + q * stride]
    do {
      const r = v[k]
      s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2
    } while (s <= z[k] && --k > -1)
    k++
    v[k] = q
    z[k] = s
    z[k + 1] = FAR
  }
  for (let q = 0, k = 0; q < length; q++) {
    while (z[k + 1] < q) k++
    const r = v[k]
    grid[offset + q * stride] = f[r] + (q - r) * (q - r)
  }
}
