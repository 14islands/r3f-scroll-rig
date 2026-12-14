// useTracker and friends, used from plain DOM components (no canvas needed).
import { test, expect, Rig } from '../helpers'

type Tracker = {
  inViewport: boolean
  scale: number[]
  rect: { top: number; bottom: number; left: number; right: number; width: number; height: number }
  bounds: { top: number; bottom: number; left: number; right: number; x: number; y: number; positiveYUpBottom: number }
  position: number[]
  scrollState: { inViewport: boolean; progress: number; visibility: number; viewport: number }
}

const tracker = (rig: Rig, name: string): Promise<Tracker> =>
  rig.eval((name) => {
    const t = window.__rig.values.trackers[name]
    return JSON.parse(JSON.stringify({ ...t, scale: [...t.scale], position: [...t.position] }))
  }, name)

// jump so the tracked elements' top edge sits at `top` px in the viewport
async function placeTop(rig: Rig, top: number) {
  const docTop = await rig.eval(() => document.querySelector('#target')!.getBoundingClientRect().top + window.scrollY)
  await rig.scrollTo(docTop - top, { immediate: true })
  await rig.page.waitForTimeout(150) // IntersectionObserver + React
}

// what the scroll state should be, from the DOM
function expected(top: number, height: number, vh: number) {
  const inside = vh - top
  return { progress: inside / (vh + height), visibility: inside / height, viewport: inside / vh }
}

test('scrollState and bounds follow the DOM element while scrolling', async ({ rig }) => {
  await rig.open('tracker')
  const vh = 720
  for (const top of [720, 600, 360 - 150, 0, -300]) {
    await placeTop(rig, top)
    const rect = await rig.rect('#target')
    const t = await tracker(rig, 'target')
    const e = expected(rect.top, rect.height, vh)
    expect(t.scrollState.progress, `progress at ${top}`).toBeCloseTo(e.progress, 2)
    expect(t.scrollState.visibility, `visibility at ${top}`).toBeCloseTo(e.visibility, 2)
    expect(t.scrollState.viewport, `viewport at ${top}`).toBeCloseTo(e.viewport, 2)
    expect(t.bounds.top, `bounds.top at ${top}`).toBeCloseTo(rect.top, 0)
    expect(t.bounds.left).toBeCloseTo(rect.left, 0)
    expect(t.bounds.positiveYUpBottom).toBeCloseTo(vh - rect.bottom, 0)
    // scene position: origin at the viewport center, y up
    expect(t.position[0]).toBeCloseTo(rect.left + rect.width / 2 - 640, 0)
    expect(t.position[1]).toBeCloseTo(-(rect.top + rect.height / 2 - vh / 2), 0)
  }
  const t = await tracker(rig, 'target')
  expect(t.scale).toEqual([256, 300, 1])
  expect(t.rect).toMatchObject({ width: 256, height: 300 })
})

test('inViewport honours rootMargin and threshold', async ({ rig }) => {
  await rig.open('tracker')
  await placeTop(rig, 720 + 100) // 100px below the fold
  expect((await tracker(rig, 'target')).inViewport).toBe(false)
  expect((await tracker(rig, 'margin')).inViewport, 'rootMargin 300px bottom').toBe(true)

  await placeTop(rig, 720 - 150) // half visible
  expect((await tracker(rig, 'target')).inViewport).toBe(true)
  expect((await tracker(rig, 'threshold')).inViewport, 'threshold 1').toBe(false)

  await placeTop(rig, 200) // fully visible
  expect((await tracker(rig, 'threshold')).inViewport).toBe(true)

  await placeTop(rig, -400) // above the viewport
  expect((await tracker(rig, 'target')).inViewport).toBe(false)
  expect((await tracker(rig, 'target')).scrollState.inViewport).toBe(false)
})

test('autoUpdate: false only updates when update() is called', async ({ rig }) => {
  await rig.open('tracker')
  await placeTop(rig, 300)
  const before = (await tracker(rig, 'manual')).scrollState.progress
  await placeTop(rig, 100)
  expect((await tracker(rig, 'manual')).scrollState.progress).toBe(before)
  await rig.eval(() => window.__rig.values.trackers.manual.update())
  const rect = await rig.rect('#manual')
  expect((await tracker(rig, 'manual')).scrollState.progress).toBeCloseTo(
    expected(rect.top, rect.height, 720).progress,
    2
  )
})

test('useWindowSize follows the viewport size', async ({ rig }) => {
  await rig.open('tracker')
  expect(await rig.value('windowSize')).toEqual({ width: 1280, height: 720 })
  await rig.page.setViewportSize({ width: 1000, height: 640 })
  await expect.poll(() => rig.value('windowSize')).toEqual({ width: 1000, height: 640 })
  // trackers re-measure with the new size
  await expect.poll(async () => (await tracker(rig, 'target')).scale[0]).toBe(200)
})

test('reflow() re-measures trackers after a layout change', async ({ rig }) => {
  await rig.open('tracker')
  await placeTop(rig, 300)
  const { reflowCompleted } = await rig.value('scrollRig')
  await rig.set({ spacer: 200 })
  await rig.page.waitForFunction(() => document.querySelector<HTMLElement>('#spacer')!.offsetHeight === 200)
  await rig.page.waitForTimeout(100)
  // without a canvas nothing watches the body: the tracker still has the old position
  const rect = await rig.rect('#target')
  expect((await tracker(rig, 'target')).bounds.top).not.toBeCloseTo(rect.top, 0)
  await rig.eval(() => window.__rig.values.reflow())
  await expect.poll(async () => (await tracker(rig, 'target')).bounds.top).toBeCloseTo(rect.top, 0)
  expect((await rig.value('scrollRig')).reflowCompleted).toBe(reflowCompleted + 1)
})

test('with a GlobalCanvas, a body height change reflows trackers automatically', async ({ rig }) => {
  await rig.open('tracker', { canvas: true })
  await placeTop(rig, 300)
  await rig.set({ spacer: 200 })
  await rig.page.waitForFunction(() => document.querySelector<HTMLElement>('#spacer')!.offsetHeight === 200)
  const rect = await rig.rect('#target')
  await expect.poll(async () => (await tracker(rig, 'target')).bounds.top).toBeCloseTo(rect.top, 0)
  expect((await tracker(rig, 'target')).rect.top).toBe(1700)
})

test('useScrollbar exposes the scroll state', async ({ rig }) => {
  await rig.open('tracker')
  await rig.wheel(120, { times: 3, interval: 30 })
  await rig.waitScrollEnd()
  const { scroll, enabled } = await rig.value('scrollbar')
  expect(enabled).toBe(true)
  expect(scroll.y).toBe(360)
  expect(scroll.limit).toBe(await rig.eval(() => document.documentElement.scrollHeight - innerHeight))
  expect(scroll.progress).toBeCloseTo(360 / scroll.limit, 3)
  expect(scroll.scrollDirection).toBe('vertical')
})
