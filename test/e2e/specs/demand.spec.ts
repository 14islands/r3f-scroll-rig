// frameloop="demand": render only when something changed, and always when something did.
import { test, expect, expectAligned, globalPasses } from '../helpers'

test('renders nothing while idle', async ({ rig }) => {
  await rig.open('basic')
  await rig.waitIdle()
  const before = await rig.frameCount()
  await rig.page.waitForTimeout(1000)
  expect(await rig.frameCount()).toBe(before)
})

test('renders one frame per Lenis step while scrolling, then stops', async ({ rig }) => {
  await rig.open('basic')
  await rig.waitIdle()
  await rig.eval(() => {
    const lenis = window.__rig.lenis()
    window.__rig.values.lenisFrames = 0
    lenis.on('scroll', () => window.__rig.values.lenisFrames++)
  })
  const frames = await rig.record(() => rig.wheel(120, { times: 4, interval: 40 }))
  const lenisFrames = await rig.value<number>('lenisFrames')
  expect(lenisFrames).toBeGreaterThan(20)
  // every Lenis step got exactly one R3F frame, plus at most a couple of extra frames
  expect(frames.length).toBeGreaterThanOrEqual(lenisFrames)
  expect(frames.length).toBeLessThanOrEqual(lenisFrames + 3)
  const before = await rig.frameCount()
  await rig.page.waitForTimeout(500)
  expect(await rig.frameCount()).toBe(before)
})

test('frameloop="always" renders the global scene every frame', async ({ rig }) => {
  await rig.open('basic', { frameloop: 'always' })
  await rig.page.waitForTimeout(300)
  await rig.startRecording()
  await rig.page.waitForTimeout(1000)
  const frames = await rig.stopRecording()
  expect(frames.length).toBeGreaterThan(20)
  for (const frame of frames) expect(globalPasses(frame)).toHaveLength(1)
})

test('a window resize renders a new, aligned frame', async ({ rig }) => {
  await rig.open('basic')
  await rig.waitIdle()
  const before = await rig.frameCount()
  await rig.page.setViewportSize({ width: 900, height: 700 })
  await rig.page.waitForFunction(() => document.querySelector('canvas')!.width === 900, null, { polling: 50 })
  await rig.waitIdle(400)
  expect(await rig.frameCount()).toBeGreaterThan(before)
  expectAligned(await rig.snapshot())
})

test('useScrollbar().scrollTo while idle starts the frameloop', async ({ rig }) => {
  await rig.open('basic')
  await rig.waitIdle()
  const before = await rig.frameCount()
  await rig.scrollTo(800)
  await rig.page.waitForTimeout(150)
  expect(await rig.frameCount()).toBeGreaterThan(before + 3)
  await rig.waitIdle()
  expect(await rig.eval(() => window.scrollY)).toBe(800)
})
