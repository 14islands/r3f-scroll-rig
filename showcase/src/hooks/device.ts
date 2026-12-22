// What to scale back on phones and tablets. Read once: a device doesn't change class while the page is open.
const media = (query: string) => typeof window !== 'undefined' && window.matchMedia(query).matches

/** The main input is a finger: native scrolling, no hover */
export const isTouch = media('(hover: none) and (pointer: coarse)')
export const isSmall = media('(max-width: 800px)')
export const reducedMotion = media('(prefers-reduced-motion: reduce)')

/** Slices per em of a word solid */
export const sliceDensity = isTouch ? 90 : 170

/** The canvas is 50% taller on touch (overscan), so it gets fewer pixels per point */
export const dpr: [number, number] = isTouch ? [1, 1.75] : [1, 2]
export const overscan = isTouch ? 0.25 : 0
