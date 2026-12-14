import { test as base, expect, Page } from '@playwright/test'

export { expect }

export type Pass = {
  kind: 'render' | 'clear' | 'clearDepth'
  scene?: 'global' | 'scene' | 'object'
  layers?: number
  calls?: number
  scissor?: boolean
  viewport?: number[]
  target?: boolean
}

export type AlignResult = {
  id: string
  missing?: boolean
  visiblePx?: number
  dom?: { top: number; bottom: number; left: number; right: number }
  gl?: { top?: number; bottom?: number; left?: number; right?: number }
  err?: number
}

export type Frame = {
  i: number
  t: number
  scrollY: number
  scrollX: number
  lenis?: number
  calls: number
  triangles: number
  passes: Pass[]
  align?: AlignResult[]
}

export type LenisState = {
  scroll: number
  targetScroll: number
  animatedScroll: number
  limit: number
  isScrolling: boolean | string
  isStopped: boolean
  options: Record<string, any>
}

type Params = Record<string, string | number | boolean>

export class Rig {
  errors: string[] = []
  blocked: string[] = []
  allowErrors: (string | RegExp)[] = []

  constructor(public page: Page) {}

  /** Load a fixture scenario and wait until it rendered its first frame */
  async open(scenario: string, params: Params = {}, { path = '/', ready = true } = {}) {
    const qs = new URLSearchParams({ scenario })
    for (const [key, value] of Object.entries(params)) {
      if (value === false) continue
      qs.set(key, value === true ? '' : String(value))
    }
    await this.page.goto(`${path}?${qs}`)
    if (ready) await this.waitReady()
  }

  async waitReady() {
    await this.page.waitForFunction(() => window.__rig?.ready, null, { polling: 50, timeout: 20_000 })
  }

  /**
   * Wait until no R3F frame was rendered for `ms` and Lenis is at rest.
   * The quiet period starts at this call at the earliest: an action just before it may not have
   * rendered its frame yet (React and requestAnimationFrame are async).
   */
  async waitIdle(ms = 300, timeout = 20_000) {
    const since = await this.eval(() => performance.now())
    await this.page.waitForFunction(([ms, since]) => window.__rig.idleFor(ms, since), [ms, since] as const, {
      polling: 50,
      timeout,
    })
  }

  /** Wait until Lenis is at rest (for frameloop="always" where the canvas never idles) */
  async waitScrollEnd(timeout = 20_000) {
    await this.page.waitForFunction(() => !window.__rig.isScrolling(), null, { polling: 50, timeout })
  }

  /** Real wheel events, dispatched by the browser */
  async wheel(deltaY: number, { times = 1, interval = 50, deltaX = 0, x = 640, y = 360 } = {}) {
    await this.page.mouse.move(x, y)
    for (let i = 0; i < times; i++) {
      await this.page.mouse.wheel(deltaX, deltaY)
      if (interval && i < times - 1) await this.page.waitForTimeout(interval)
    }
  }

  eval<R, A = undefined>(fn: (arg: A) => R | Promise<R>, arg?: A): Promise<R> {
    return this.page.evaluate(fn as any, arg) as Promise<R>
  }

  set(state: Record<string, any>) {
    return this.eval((s) => window.__rig.set(s), state)
  }

  startRecording({ align = false } = {}) {
    return this.eval((align) => window.__rig.startRecording({ align }), align)
  }

  stopRecording(): Promise<Frame[]> {
    return this.eval(() => window.__rig.stopRecording())
  }

  /** Record every R3F frame while `action` runs, then until the canvas is idle */
  async record(action: () => Promise<unknown>, { align = false, idle = 300 } = {}): Promise<Frame[]> {
    await this.startRecording({ align })
    await action()
    await this.waitIdle(idle)
    return this.stopRecording()
  }

  /** Request one R3F frame and wait for it */
  nextFrame() {
    return this.eval(() => window.__rig.nextFrame())
  }

  frameCount(): Promise<number> {
    return this.eval(() => window.__rig.frame)
  }

  lastFrame(): Promise<Frame> {
    return this.eval(() => window.__rig.lastFrame)
  }

  /** GL vs DOM alignment of every visible [data-gl] element, read from the current drawing buffer */
  snapshot(): Promise<AlignResult[]> {
    return this.eval(() => window.__rig.snapshot())
  }

  measure(selector: string, color?: string): Promise<AlignResult> {
    return this.eval(([s, c]) => window.__rig.measure(s, c), [selector, color] as const)
  }

  pixel(x: number, y: number): Promise<number[]> {
    return this.eval(([x, y]) => window.__rig.pixel(x, y), [x, y] as const)
  }

  rect(
    selector: string
  ): Promise<{ top: number; bottom: number; left: number; right: number; width: number; height: number }> {
    return this.eval((s) => {
      const r = document.querySelector(s)!.getBoundingClientRect()
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }
    }, selector)
  }

  lenis(): Promise<LenisState | null> {
    return this.eval(() => {
      const l = window.__rig.lenis()
      if (!l) return null
      const { scroll, targetScroll, animatedScroll, limit, isScrolling, isStopped, options } = l
      const plain = Object.fromEntries(
        Object.entries(options).filter(([, v]) => typeof v !== 'object' && typeof v !== 'function')
      )
      return { scroll, targetScroll, animatedScroll, limit, isScrolling, isStopped, options: plain }
    })
  }

  /** scrollTo from the global store (useScrollbar().scrollTo) */
  scrollTo(target: number | string, options: Record<string, any> = {}) {
    return this.eval(([t, o]) => window.__rig.store.getState().scrollTo(t, o), [target, options] as const)
  }

  counter(name: string): Promise<number> {
    return this.eval((n) => window.__rig.counters[n] || 0, name)
  }

  events(type: string): Promise<any[]> {
    return this.eval((t) => window.__rig.events(t), type)
  }

  value<T = any>(name: string): Promise<T> {
    return this.eval((n) => window.__rig.values[n], name)
  }
}

export const test = base.extend<{ rig: Rig }>({
  rig: async ({ page }, use) => {
    const rig = new Rig(page)
    page.on('pageerror', (e) => rig.errors.push(`pageerror: ${e.message}`))
    page.on('console', (m) => {
      if (m.type() === 'error') rig.errors.push(`console.error: ${m.text()}`)
    })
    // the fixtures are self contained: fail loudly if anything reaches for the network
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url())
      if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') return route.continue()
      rig.blocked.push(url.href)
      return route.abort()
    })
    await use(rig)
    const errors = rig.errors.filter(
      (e) => !rig.allowErrors.some((allowed) => (typeof allowed === 'string' ? e.includes(allowed) : allowed.test(e)))
    )
    expect(errors, 'unexpected page errors').toEqual([])
    expect(rig.blocked, 'unexpected network requests').toEqual([])
  },
})

// ---------------------------------------------------------------------------
// Frame analysis

// Chrome keeps scroll offsets on whole pixels while Lenis scrolls fractionally, so DOM and GL can
// legitimately differ by < 1px. A frame of lag shows up as several px.
export const ALIGN_TOLERANCE = 1.5

// ScrollScene (hideOffscreen) shows a mesh when IntersectionObserver reports its element in view. That report,
// and the React update after it, run as separate tasks, so a mesh can be missing for its first frames in view.
// Measured with 3 parallel workers on SwiftShader: mostly 0-2 frames, up to 5. A mesh missing after it was
// drawn is always a failure.
export const POP_IN_FRAMES = Number(process.env.E2E_POP_IN_FRAMES ?? 6)

type Miss = { frame: number; id: string; visiblePx?: number }

/**
 * Worst GL vs DOM edge distance over all frames and elements.
 * Elements less than `minVisible` px in view are ignored. An element missing from the canvas before it was drawn,
 * for at most `popInFrames` frames after entering the viewport, counts as pop-in. Anything else is missing.
 */
export function worstAlignment(frames: Frame[], { minVisible = 4, popInFrames = POP_IN_FRAMES } = {}) {
  let worst = { err: 0, frame: -1, id: '', result: null as AlignResult | null }
  const missing: Miss[] = []
  const popIn: Miss[] = []
  const entered: Record<string, { index: number; drawn: boolean }> = {}
  let checked = 0
  let longestPopIn = 0 // most frames an element waited to be drawn after entering the viewport
  frames.forEach((frame, index) => {
    if (!frame.align) return
    const seen = new Set<string>()
    for (const result of frame.align) {
      if ((result.visiblePx ?? 0) < minVisible) continue
      seen.add(result.id)
      const streak = (entered[result.id] ??= { index, drawn: false })
      checked++
      if (result.missing) {
        const entry = { frame: frame.i, id: result.id, visiblePx: result.visiblePx }
        const waited = index - streak.index + 1
        if (!streak.drawn && waited <= popInFrames) {
          popIn.push(entry)
          longestPopIn = Math.max(longestPopIn, waited)
        } else missing.push(entry)
        continue
      }
      streak.drawn = true
      if ((result.err ?? 0) > worst.err) worst = { err: result.err!, frame: frame.i, id: result.id, result }
    }
    for (const id of Object.keys(entered)) if (!seen.has(id)) delete entered[id]
  })
  return { ...worst, missing, popIn, longestPopIn, checked }
}

/**
 * Assert every measured element was drawn and within tolerance.
 * Recorded frames allow pop-in. A snapshot (one frame, taken at rest) allows none.
 */
export function expectAligned(frames: Frame[] | AlignResult[], label = '') {
  const recorded = !!(frames[0] as Frame | undefined)?.passes
  const list: Frame[] = recorded ? (frames as Frame[]) : [{ align: frames } as Frame]
  const result = worstAlignment(list, { popInFrames: recorded ? POP_IN_FRAMES : 0 })
  const prefix = label ? label + ': ' : ''
  expect(result.checked, prefix + 'measured elements').toBeGreaterThan(0)
  expect(result.missing, prefix + 'visible elements missing from the canvas').toEqual([])
  expect(
    result.err,
    `${prefix}worst misalignment at frame ${result.frame} (${result.id}): ${JSON.stringify(result.result)}`
  ).toBeLessThanOrEqual(ALIGN_TOLERANCE)
  return result
}

/** Scroll position change per frame */
export function scrollDeltas(frames: Frame[], axis: 'scrollY' | 'scrollX' = 'scrollY') {
  return frames.slice(1).map((f, i) => f[axis] - frames[i][axis])
}

export const renderPasses = (frame: Frame) => frame.passes.filter((p) => p.kind === 'render')
export const globalPasses = (frame: Frame) => renderPasses(frame).filter((p) => p.scene === 'global')

export const near = (a: number, b: number, tolerance: number) => Math.abs(a - b) <= tolerance

declare global {
  interface Window {
    __rig: any
  }
}
