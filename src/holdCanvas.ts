/** Scroll positions between which something `position: sticky` stands still: where it starts to stick and lets go */
export type HoldRange = { start: number; end: number }

const EVERYWHERE: HoldRange = { start: 0, end: 1e6 }
const NOWHERE: HoldRange = { start: 0, end: 0 }

const holds = new Map<unknown, HoldRange>()
const listeners = new Set<() => void>()

/**
 * Holds a `scrollWithPage` canvas still on screen, for scenes that belong to a `position: sticky` element.
 *
 * - a range: between these scroll positions. Set it before the page gets there: the browser then holds and releases the
 *   canvas in the same moment as the sticky element, without waiting for a frame.
 * - `true`: everywhere, for instance during a page transition.
 * - `false`: `owner` doesn't need it anymore.
 *
 * Does nothing without `scrollWithPage`: that canvas always stands still.
 */
export function holdCanvas(owner: unknown, range: HoldRange | boolean) {
  const next = range === true ? EVERYWHERE : range || undefined
  const prev = holds.get(owner)
  if (prev?.start === next?.start && prev?.end === next?.end) return
  if (next) holds.set(owner, next)
  else holds.delete(owner)
  listeners.forEach((listener) => listener())
}

/** The range the page is in, or the one closest to it */
export function closestHold(scroll: number): HoldRange {
  let closest = NOWHERE
  let distance = Infinity
  for (const range of holds.values()) {
    if (range === EVERYWHERE) return range
    const d = Math.max(range.start - scroll, scroll - range.end, 0)
    if (d < distance) {
      closest = range
      distance = d
    }
  }
  return closest
}

export function onHoldChange(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
