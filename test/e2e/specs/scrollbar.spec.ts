// SmoothScrollbar props, global state and imperative API.
import { test, expect, expectAligned, Rig } from '../helpers'

const scrollY = (rig: Rig) => rig.eval(() => window.scrollY)
const htmlClasses = (rig: Rig) => rig.eval(() => [...document.documentElement.classList])

test('exposes Lenis and the smooth scroll state globally', async ({ rig }) => {
  await rig.open('basic')
  const state = await rig.eval(() => {
    const s = window.__rig.store.getState()
    return { has: s.hasSmoothScrollbar, lenis: !!s.__lenis, direction: s.scroll.scrollDirection }
  })
  expect(state).toEqual({ has: true, lenis: true, direction: 'vertical' })
  expect(await htmlClasses(rig)).toContain('js-smooth-scrollbar-enabled')
  expect(await htmlClasses(rig)).not.toContain('js-smooth-scrollbar-disabled')
  expect((await rig.lenis())!.options).toMatchObject({ orientation: 'vertical', smoothWheel: true })
})

test('onScroll prop and global scroll state carry the Lenis scroll data', async ({ rig }) => {
  await rig.open('basic')
  await rig.wheel(300, { times: 2 })
  await rig.waitIdle()
  const limit = await rig.eval(() => document.documentElement.scrollHeight - innerHeight)
  const y = await scrollY(rig)
  expect(y).toBe(600)
  expect(await rig.counter('onScroll')).toBeGreaterThan(5)
  const last = await rig.value('lastOnScroll')
  expect(last).toMatchObject({ limit, direction: 1 })
  expect(last.scroll).toBeCloseTo(600, 0)
  expect(last.progress).toBeCloseTo(600 / limit, 3)
  const store = await rig.eval(() => ({ ...window.__rig.store.getState().scroll }))
  expect(store).toMatchObject({ x: 0, limit, direction: 1 })
  expect(store.y).toBeCloseTo(600, 0)
  expect(store.progress).toBeCloseTo(600 / limit, 3)
})

test('config prop reaches Lenis and is not mutated', async ({ rig }) => {
  // the fixture passes a frozen object: writing to it throws in the page
  await rig.open('basic', { wheelMultiplier: 2, lerp: 0.2 })
  expect((await rig.lenis())!.options).toMatchObject({ wheelMultiplier: 2, lerp: 0.2 })
  await rig.wheel(100)
  await rig.waitIdle()
  expect(await scrollY(rig)).toBe(200)
})

test('locked stops scrolling until unlocked', async ({ rig }) => {
  await rig.open('basic')
  await rig.set({ locked: true })
  await rig.nextFrame()
  expect((await rig.lenis())!.isStopped).toBe(true)
  await rig.wheel(300, { times: 2 })
  await rig.page.waitForTimeout(400)
  await rig.waitIdle()
  expect(await scrollY(rig)).toBe(0)

  await rig.set({ locked: false })
  await rig.nextFrame()
  await rig.wheel(300)
  await rig.waitIdle()
  expect(await scrollY(rig)).toBe(300)
})

test('enabled={false} falls back to native scrolling and flags the document', async ({ rig }) => {
  await rig.open('basic', { native: true })
  expect(await htmlClasses(rig)).toContain('js-smooth-scrollbar-disabled')
  expect(await htmlClasses(rig)).not.toContain('js-smooth-scrollbar-enabled')
  expect(await rig.eval(() => window.__rig.store.getState().hasSmoothScrollbar)).toBe(false)
  expect((await rig.lenis())!.options).toMatchObject({ smoothWheel: false, syncTouch: false })
  // the canvas still follows the native scroll
  await rig.eval(() => window.scrollTo(0, 700))
  await rig.waitIdle()
  expect(await rig.eval(() => window.__rig.store.getState().scroll.y)).toBe(700)
  expectAligned(await rig.snapshot())
})

async function watchPointerEvents(rig: Rig) {
  await rig.eval(() => {
    const seen: string[] = (window.__rig.values.pointerEvents = [])
    new MutationObserver(() => seen.push(document.documentElement.style.pointerEvents)).observe(
      document.documentElement,
      { attributes: true, attributeFilter: ['style'] }
    )
  })
}

test('disablePointerOnScroll turns off pointer events on <html> while scrolling fast', async ({ rig }) => {
  await rig.open('basic')
  await watchPointerEvents(rig)
  await rig.wheel(400, { times: 3 })
  await rig.waitIdle()
  const seen: string[] = await rig.value('pointerEvents')
  expect(seen[0]).toBe('none')
  expect(seen.at(-1)).toBe('auto')
  expect(await rig.eval(() => document.documentElement.style.pointerEvents)).toBe('auto')
})

test('disablePointerOnScroll={false} leaves pointer events alone', async ({ rig }) => {
  await rig.open('basic', { keepPointer: true })
  await watchPointerEvents(rig)
  await rig.wheel(400, { times: 3 })
  await rig.waitIdle()
  expect(await scrollY(rig)).toBe(1200)
  expect(await rig.value('pointerEvents')).toEqual([])
})

test('updateGlobalState={false} keeps the scrollbar out of the global store', async ({ rig }) => {
  await rig.open('basic', { noGlobal: true })
  const state = await rig.eval(() => {
    const s = window.__rig.store.getState()
    return { has: s.hasSmoothScrollbar, lenis: !!s.__lenis, y: s.scroll.y }
  })
  expect(state).toEqual({ has: false, lenis: false, y: 0 })
  const classes = await htmlClasses(rig)
  expect(classes).not.toContain('js-smooth-scrollbar-enabled')
  expect(classes).not.toContain('js-smooth-scrollbar-disabled')
  // it still scrolls, and still calls its own onScroll
  await rig.wheel(300)
  await rig.page.waitForFunction(() => window.scrollY === 300, null, { polling: 50, timeout: 5000 })
  expect(await rig.counter('onScroll')).toBeGreaterThan(0)
  expect(await rig.eval(() => window.__rig.store.getState().scroll.y)).toBe(0)
})

test('scrollRestoration prop sets history.scrollRestoration', async ({ rig }) => {
  await rig.open('basic')
  expect(await rig.eval(() => history.scrollRestoration)).toBe('auto')
  await rig.open('basic', { restoration: 'manual' })
  expect(await rig.eval(() => history.scrollRestoration)).toBe('manual')
})

test('ref exposes scrollTo, stop, start and on', async ({ rig }) => {
  await rig.open('basic')
  const unsubscribeType = await rig.eval(() => {
    const ref = window.__rig.values.scrollbarRef.current
    window.__rig.values.refScrolls = []
    const off = ref.on('scroll', (l: any) => window.__rig.values.refScrolls.push(l.scroll))
    return typeof off
  })
  expect(unsubscribeType).toBe('function')

  // scrollTo starts the idle frameloop by itself
  await rig.eval(() => window.__rig.values.scrollbarRef.current.scrollTo(500))
  await rig.page.waitForFunction(() => window.scrollY === 500, null, { polling: 50, timeout: 5000 })
  await rig.waitIdle()
  const scrolls: number[] = await rig.value('refScrolls')
  expect(scrolls.length).toBeGreaterThan(5)
  expect(scrolls.at(-1)).toBeCloseTo(500, 0)

  await rig.eval(() => window.__rig.values.scrollbarRef.current.stop())
  await rig.wheel(300)
  await rig.page.waitForTimeout(400)
  expect(await scrollY(rig)).toBe(500)

  await rig.eval(() => window.__rig.values.scrollbarRef.current.start())
  await rig.wheel(300)
  await rig.waitIdle()
  expect(await scrollY(rig)).toBe(800)
})

test('global onScroll subscription gets the current state once, then updates, until unsubscribed', async ({ rig }) => {
  await rig.open('basic')
  await rig.scrollTo(400, { immediate: true })
  await rig.waitIdle()
  const before = await rig.counter('onScroll')
  const initial = await rig.eval(() => {
    const calls: number[] = (window.__rig.values.subCalls = [])
    window.__rig.values.unsubscribe = window.__rig.store.getState().onScroll((l: any) => calls.push(l.scroll))
    return [...calls]
  })
  // called synchronously with the current position, without re-notifying other listeners
  expect(initial).toEqual([400])
  expect(await rig.counter('onScroll')).toBe(before)

  await rig.wheel(200)
  await rig.waitIdle()
  const calls: number[] = await rig.value('subCalls')
  expect(calls.length).toBeGreaterThan(5)
  expect(calls.at(-1)).toBeCloseTo(600, 0)

  await rig.eval(() => window.__rig.values.unsubscribe())
  await rig.wheel(200)
  await rig.waitIdle()
  expect(await rig.value('subCalls')).toHaveLength(calls.length)
})

test('horizontal scrollbar reports x in the global state', async ({ rig }) => {
  await rig.open('basic', { horizontal: true })
  expect(await rig.eval(() => window.__rig.store.getState().scroll.scrollDirection)).toBe('horizontal')
  expect((await rig.lenis())!.options).toMatchObject({ orientation: 'horizontal' })
  await rig.scrollTo(500)
  await rig.waitIdle()
  const s = await rig.eval(() => ({ ...window.__rig.store.getState().scroll }))
  expect(s.y).toBe(0)
  expect(s.x).toBeCloseTo(500, 0)
  expect(await rig.eval(() => window.scrollX)).toBe(500)
})

test('renders function children', async ({ rig }) => {
  await rig.open('basic', { scrollbarChildren: true })
  await expect(rig.page.locator('#scrollbar-child')).toHaveAttribute('data-props', '{}')
})
