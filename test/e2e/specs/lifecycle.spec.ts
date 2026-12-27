// Mounting, unmounting and reconfiguring the canvas and scrollbar at runtime.
import { test, expect, expectAligned, Rig } from '../helpers'

const scrollY = (rig: Rig) => rig.eval(() => window.scrollY)

/** One wheel step of 300px must scroll exactly 300px: a leftover Lenis instance would double it */
async function expectSingleScroller(rig: Rig) {
  const before = await scrollY(rig)
  const frames = await rig.record(() => rig.wheel(300), { align: true })
  expect(await scrollY(rig)).toBe(before + 300)
  expect(frames.length, 'frames rendered while scrolling').toBeGreaterThan(10)
  expectAligned(frames)
}

test('a canvas mounted after the scrollbar takes over driving Lenis', async ({ rig }) => {
  await rig.open('basic', { noCanvas: true })
  // Lenis runs on its own requestAnimationFrame loop while there is no canvas
  await rig.wheel(450, { times: 2 })
  await rig.page.waitForFunction(() => window.scrollY === 900 && !window.__rig.isScrolling(), null, { polling: 50 })

  await rig.set({ canvas: true })
  await rig.page.waitForFunction(() => window.__rig.frame > 0, null, { polling: 50 })
  await rig.waitIdle()
  // switching scrollbar implementation keeps the position
  expect(await scrollY(rig)).toBe(900)
  expect(await rig.eval(() => window.__rig.store.getState().isCanvasAvailable)).toBe(true)
  expectAligned(await rig.snapshot(), 'after mount')
  await expectSingleScroller(rig)
})

test('a canvas that mounts during a smooth scroll does not stop it', async ({ rig }) => {
  await rig.open('basic', { noCanvas: true, lerp: 0.03 })
  await rig.scrollTo(1500)
  await rig.page.waitForFunction(() => window.scrollY > 100, null, { polling: 10 })
  await rig.set({ canvas: true })
  expect(await scrollY(rig)).toBeLessThan(1500)
  await rig.page.waitForFunction(() => window.scrollY === 1500 && !window.__rig.isScrolling(), null, { polling: 50 })
  await rig.waitIdle()
  expectAligned(await rig.snapshot(), 'after the scroll')
})

test('SmoothScrollbar unmount and remount', async ({ rig }) => {
  await rig.open('basic')
  await rig.scrollTo(600, { immediate: true })
  await rig.waitIdle()

  await rig.set({ scrollbar: false })
  await rig.page.waitForFunction(() => !window.__rig.store.getState().__lenis, null, { polling: 50 })
  const classes = await rig.eval(() => [...document.documentElement.classList])
  expect(classes).not.toContain('js-smooth-scrollbar-enabled')
  expect(classes).not.toContain('js-smooth-scrollbar-disabled')
  expect(await scrollY(rig)).toBe(600)

  await rig.set({ scrollbar: true })
  await rig.page.waitForFunction(() => !!window.__rig.store.getState().__lenis, null, { polling: 50 })
  await rig.waitIdle()
  expect(await scrollY(rig)).toBe(600)
  expect(await rig.eval(() => document.documentElement.classList.contains('js-smooth-scrollbar-enabled'))).toBe(true)
  expectAligned(await rig.snapshot(), 'after remount')
  await expectSingleScroller(rig)
})

test('toggling enabled at runtime switches between native and smooth scrolling', async ({ rig }) => {
  await rig.open('basic')
  await rig.scrollTo(300, { immediate: true })
  await rig.waitIdle()

  await rig.set({ enabled: false })
  await rig.page.waitForFunction(() => window.__rig.lenis()?.options.smoothWheel === false, null, { polling: 50 })
  expect(await rig.eval(() => document.documentElement.classList.contains('js-smooth-scrollbar-disabled'))).toBe(true)
  expect(await scrollY(rig)).toBe(300)
  // native scroll still drives the canvas
  await rig.eval(() => window.scrollTo(0, 800))
  await rig.waitIdle()
  expect(await rig.eval(() => window.__rig.store.getState().scroll.y)).toBe(800)
  expectAligned(await rig.snapshot(), 'native')

  await rig.set({ enabled: true })
  await rig.page.waitForFunction(() => window.__rig.lenis()?.options.smoothWheel === true, null, { polling: 50 })
  await rig.waitIdle()
  expect(await scrollY(rig)).toBe(800)
  expect(await rig.eval(() => document.documentElement.classList.contains('js-smooth-scrollbar-enabled'))).toBe(true)
  await expectSingleScroller(rig)
})

test('GlobalCanvas unmount hands Lenis back to its own loop, remount restores the meshes', async ({ rig }) => {
  await rig.open('basic')
  await rig.scrollTo(500, { immediate: true })
  await rig.waitIdle()

  await rig.set({ canvas: false })
  await rig.page.waitForFunction(() => !document.querySelector('canvas'), null, { polling: 50 })
  expect(await rig.eval(() => window.__rig.store.getState().isCanvasAvailable)).toBe(false)
  expect(await rig.eval(() => document.documentElement.classList.contains('js-has-global-canvas'))).toBe(false)
  // smooth scrolling keeps working without the R3F frameloop
  await rig.wheel(300)
  await rig.page.waitForFunction(() => window.scrollY === 800 && !window.__rig.isScrolling(), null, {
    polling: 50,
    timeout: 5000,
  })

  const frame = await rig.frameCount()
  await rig.set({ canvas: true })
  await rig.page.waitForFunction((f) => window.__rig.frame > f, frame, { polling: 50 })
  await rig.waitIdle()
  expect(await scrollY(rig)).toBe(800)
  expectAligned(await rig.snapshot(), 'after remount')
  await expectSingleScroller(rig)
})
