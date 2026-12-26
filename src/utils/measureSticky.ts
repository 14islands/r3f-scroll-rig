import type { Rect } from '../hooks/useTrackerTypes'

export type StickyMeasure = {
  /** where the tracked element is on the page while nothing sticks yet, in px */
  rect: Rect
  /** the scroll positions where the sticky element starts to stick and where it lets go. The same if it never sticks */
  start: number
  end: number
}

/** The element that sticks to the top of the window: `el` itself, or the closest one around it */
export function findSticky(el: HTMLElement): HTMLElement | null {
  for (let node: HTMLElement | null = el; node; node = node.parentElement) {
    const { position, top } = getComputedStyle(node)
    if (/sticky$/.test(position) && top !== 'auto') return node
  }
  return null
}

const px = (value: string) => parseFloat(value) || 0

/**
 * Where `el` is on the page, and between which scroll positions `sticky` (`el` or a parent of it) holds it still.
 * Works at any scroll position, also while it sticks.
 */
export function measureSticky(
  el: HTMLElement,
  sticky: HTMLElement | null,
  { x: scrollX, y: scrollY }: { x: number; y: number }
): StickyMeasure {
  const onPage = ({ top, bottom, left, right, width, height }: DOMRect): Rect => ({
    top: top + scrollY,
    bottom: bottom + scrollY,
    left: left + scrollX,
    right: right + scrollX,
    width,
    height,
  })

  if (!sticky) {
    const rect = onPage(el.getBoundingClientRect())
    return { rect, start: rect.top, end: rect.top }
  }

  const { top, marginBottom } = getComputedStyle(sticky)
  const offset = px(top)

  // Below the line it sticks to, it's where the layout put it. Anywhere else it may have been moved: put it back for the
  // measurement. Nothing is painted in between. `relative` instead of `static`, it stays the parent of absolute children.
  // No scroll anchoring to something that moves, the page would jump
  const moved = sticky.getBoundingClientRect().top <= offset + 1
  const { style } = sticky
  const css = style.cssText
  if (moved) style.cssText += ';position:relative!important;inset:auto!important;overflow-anchor:none!important'
  const own = onPage(sticky.getBoundingClientRect())
  const rect = el === sticky ? own : onPage(el.getBoundingClientRect())
  if (moved) {
    style.cssText = css
    if (!css) sticky.removeAttribute('style')
  }

  // it sticks inside of the content box of its parent
  const area = sticky.parentElement!
  const { paddingBottom, borderBottomWidth } = getComputedStyle(area)
  const areaBottom = area.getBoundingClientRect().bottom + scrollY - px(paddingBottom) - px(borderBottomWidth)
  const start = own.top - offset
  return { rect, start, end: Math.max(start, start + areaBottom - px(marginBottom) - own.bottom) }
}
