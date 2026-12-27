import type { Frame } from './simulation'
import type { Photo } from './world'

export type Lattice = Frame & { photo: Photo }
export type Station = { station: number; first: number; last: number; slots: number }

/**
 * Splits the grains over the photos of each station: a grid of places per photo, all with the same spacing, and
 * together no more than there are grains.
 */
export function buildLattices(photos: Photo[], grains: number) {
  const lattices: Lattice[] = []
  const stations: Station[] = []
  let slotBase = 0
  let maskBase = 0
  let columnBase = 0

  const ids = [...new Set(photos.map((p) => p.station))].sort((a, b) => a - b)
  for (const station of ids) {
    const own = photos.filter((p) => p.station === station)
    const area = own.reduce((sum, { tracker: { rect } }) => sum + rect.width * rect.height, 0)
    let spacing = Math.sqrt(area / (grains * 0.985))
    let sizes: { cols: number; rows: number }[] = []
    let slots = Infinity
    while (slots > grains) {
      sizes = own.map(({ tracker: { rect } }) => ({
        cols: Math.max(4, Math.round(rect.width / spacing)),
        rows: Math.max(4, Math.round(rect.height / spacing)),
      }))
      slots = sizes.reduce((sum, { cols, rows }) => sum + cols * rows, 0)
      spacing *= 1.002
    }
    stations.push({ station, first: lattices.length, last: lattices.length + own.length, slots })
    own.forEach((photo, i) => {
      const { cols, rows } = sizes[i]
      const words = Math.ceil(rows / 32)
      lattices.push({ photo, station, cols, rows, words, slotBase, maskBase, columnBase })
      slotBase += cols * rows
      maskBase += cols * words
      columnBase += cols
    })
  }
  return { lattices, stations, slots: slotBase, masks: maskBase, columns: columnBase }
}

/** Reads every photo at the size of its lattice, cropped like `object-fit: cover`. The source is the <img> on the page */
export async function readPhotos(lattices: Lattice[], total: number) {
  const colors = new Uint32Array(total)
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  await Promise.all(lattices.map(({ photo }) => photo.image.decode().catch(() => {})))
  for (const { photo, cols, rows, slotBase } of lattices) {
    const { image } = photo
    canvas.width = cols
    canvas.height = rows
    ctx.imageSmoothingQuality = 'high'
    const scale = Math.max(cols / image.naturalWidth, rows / image.naturalHeight)
    const width = image.naturalWidth * scale
    const height = image.naturalHeight * scale
    ctx.drawImage(image, (cols - width) / 2, (rows - height) / 2, width, height)
    colors.set(new Uint32Array(ctx.getImageData(0, 0, cols, rows).data.buffer), slotBase)
  }
  return colors
}
