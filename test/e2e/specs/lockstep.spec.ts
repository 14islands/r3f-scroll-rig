// The canvas must move with the DOM on the same frame: every rendered frame is read back from the
// drawing buffer and the edges of each solid color plane are compared to its DOM element's rect.
import { test, expect, expectAligned, scrollDeltas, Frame, ALIGN_TOLERANCE } from '../helpers'

const moved = (frames: Frame[], axis: 'scrollY' | 'scrollX' = 'scrollY') =>
  scrollDeltas(frames, axis).filter((d) => d !== 0).length

test('GL matches the DOM on every frame of a smooth wheel scroll', async ({ rig }) => {
  await rig.open('basic')
  await rig.waitIdle()
  const frames = await rig.record(() => rig.wheel(120, { times: 10, interval: 40 }), { align: true })
  expect(moved(frames)).toBeGreaterThan(20)
  expectAligned(frames)
})

test('stays aligned scrolling back up', async ({ rig }) => {
  await rig.open('basic')
  await rig.scrollTo(2500, { immediate: true })
  await rig.waitIdle()
  const frames = await rig.record(() => rig.wheel(-120, { times: 10, interval: 40 }), { align: true })
  expect(moved(frames)).toBeGreaterThan(20)
  expect(frames.at(-1)!.scrollY).toBeLessThan(2500)
  expectAligned(frames)
})

test('first frame after idle eases in instead of jumping to the target', async ({ rig }) => {
  await rig.open('basic')
  await rig.waitIdle(600) // longer than any frame gap the scrollbar treats as continuous
  const frames = await rig.record(() => rig.wheel(120), { align: true })
  const firstStep = frames.find((f) => f.scrollY > 0)!
  expect(firstStep.scrollY, 'first step').toBeGreaterThan(0)
  expect(firstStep.scrollY, 'first step').toBeLessThan(120 * 0.35)
  expect(moved(frames), 'frames with movement').toBeGreaterThan(10)
  expect(frames.at(-1)!.scrollY).toBe(120)
  expectAligned(frames)
})

test('scrolls at full speed when frames are slower than 10fps', async ({ rig }) => {
  // a frame gap over 100ms while Lenis animates is a slow device, not idle time
  await rig.open('basic', { frameMs: 180 })
  await rig.waitIdle(600)
  await rig.wheel(120, { times: 5, interval: 20 }) // returns once the page handled the events
  const start = await rig.eval(() => performance.now())
  await rig.page.waitForFunction(() => window.scrollY >= 600 * 0.95, null, { polling: 20, timeout: 20_000 })
  const elapsed = (await rig.eval(() => performance.now())) - start
  // Lenis (lerp 0.1) is within 5% about half a second after the last event, at any frame rate.
  // Stepping 1/60s per 180ms frame took over 4s.
  expect(elapsed).toBeLessThan(1500)
})

test('wheel scroll reaches the Lenis target and then the frameloop stops', async ({ rig }) => {
  await rig.open('basic')
  await rig.waitIdle()
  const frames = await rig.record(() => rig.wheel(120, { times: 3, interval: 30 }))
  const lenis = await rig.lenis()
  expect(lenis!.isScrolling).toBe(false)
  expect(lenis!.targetScroll).toBe(360)
  expect(frames.at(-1)!.scrollY).toBe(360)
  // frames rendered after Lenis stopped animating (Lenis moves sub-pixel for a while after scrollY settles)
  const lastMove = frames.findLastIndex((f, i) => i > 0 && f.lenis !== frames[i - 1].lenis)
  expect(lastMove).toBeGreaterThan(0)
  expect(frames.length - 1 - lastMove, 'trailing frames').toBeLessThanOrEqual(2)
})

test('scrollTo() from idle animates to the target and stays aligned', async ({ rig }) => {
  await rig.open('basic')
  await rig.waitIdle()
  const frames = await rig.record(() => rig.scrollTo(1500), { align: true })
  expect(moved(frames)).toBeGreaterThan(10)
  expect(frames.at(-1)!.scrollY).toBe(1500)
  expectAligned(frames)
})

test('scrollTo() an element or selector, with offset', async ({ rig }) => {
  await rig.open('basic')
  await rig.waitIdle()
  await rig.scrollTo('#box5')
  await rig.waitIdle()
  expect(Math.round((await rig.rect('#box5')).top)).toBe(0)
  await rig.eval(() => window.__rig.store.getState().scrollTo(document.querySelector('#box3'), { offset: -100 }))
  await rig.waitIdle()
  expect(Math.round((await rig.rect('#box3')).top)).toBe(100)
  expectAligned(await rig.snapshot())
})

test('scrollTo() with immediate renders the new position right away', async ({ rig }) => {
  await rig.open('basic')
  await rig.waitIdle()
  const frames = await rig.record(() => rig.scrollTo(2000, { immediate: true }), { align: true })
  expect(frames.length).toBeGreaterThan(0)
  expect(frames.length).toBeLessThanOrEqual(3)
  expect(frames[0].scrollY).toBe(2000)
  // elements that appear through the jump can pop in a frame late, but must be drawn
  expectAligned(frames)
  expectAligned(await rig.snapshot(), 'at rest')
})

test('keyboard scrolling (native) realigns once the scroll settles', async ({ rig }) => {
  await rig.open('basic')
  await rig.waitIdle()
  await rig.page.keyboard.press('PageDown')
  await rig.page.waitForFunction(() => window.scrollY > 0, null, { polling: 50 })
  await rig.waitIdle(400)
  expect(await rig.eval(() => window.scrollY)).toBeGreaterThan(300)
  expectAligned(await rig.snapshot())
})

test('native wheel scrolling (enabled=false) realigns once the scroll settles', async ({ rig }) => {
  await rig.open('basic', { native: true })
  await rig.waitIdle()
  await rig.wheel(120, { times: 5, interval: 40 })
  await rig.page.waitForTimeout(100)
  await rig.waitIdle(400)
  expect(await rig.eval(() => window.scrollY)).toBeGreaterThan(300)
  expectAligned(await rig.snapshot())
})

test('horizontal scrolling is aligned on every frame', async ({ rig }) => {
  await rig.open('basic', { horizontal: true })
  await rig.waitIdle()
  const frames = await rig.record(() => rig.wheel(120, { times: 10, interval: 40 }), { align: true })
  expect(moved(frames, 'scrollX')).toBeGreaterThan(20)
  expect(frames.at(-1)!.scrollY).toBe(0)
  expectAligned(frames)
  expect(await rig.eval(() => window.__rig.store.getState().scroll.scrollDirection)).toBe('horizontal')
})

test('scrollInContainer scrolls the body and stays aligned', async ({ rig }) => {
  await rig.open('basic', { container: true })
  await rig.waitIdle()
  expect(await rig.eval(() => document.documentElement.classList.contains('ScrollRig-scrollHtml'))).toBe(true)
  expect(await rig.eval(() => document.body.classList.contains('ScrollRig-scrollWrapper'))).toBe(true)
  const frames = await rig.record(() => rig.wheel(120, { times: 8, interval: 40 }), { align: true })
  expect(await rig.eval(() => window.scrollY)).toBe(0)
  expect(await rig.eval(() => document.body.scrollTop)).toBeGreaterThan(500)
  expectAligned(frames)
})
