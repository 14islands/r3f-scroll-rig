import * as rig from '@14islands/r3f-scroll-rig'

type Hold = (owner: unknown, range: { start: number; end: number } | boolean) => void

/**
 * On touch the canvas scrolls with the page (see Canvas.tsx). This holds it still while a sticky stage does, or during a
 * page transition. The published package doesn't have it before the next release (`yarn dev:npm`).
 */
export const holdCanvas: Hold = (owner, range) => (rig as { holdCanvas?: Hold }).holdCanvas?.(owner, range)
