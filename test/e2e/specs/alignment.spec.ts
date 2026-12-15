// Every camera / render configuration must map DOM pixels to canvas pixels exactly.
import { test, expect, expectAligned, Frame, ALIGN_TOLERANCE } from '../helpers'

const configs: [string, Record<string, any>][] = [
  ['perspective camera', {}],
  ['orthographic camera', { ortho: true }],
  ['scaleMultiplier 0.01', { scale: 0.01 }],
  ['orthographic + scaleMultiplier 0.01', { ortho: true, scale: 0.01 }],
  ['camera fov 20', { fov: 20 }],
  ['camera position z 300', { camz: 300 }],
  ['frameloop always', { frameloop: 'always' }],
  ['globalRender={false}', { globalRender: 0 }],
  ['ScrollScene scissor', { scissor: true }],
]

for (const [name, params] of configs) {
  test(`${name}: aligned at rest and while scrolling`, async ({ rig }) => {
    await rig.open('basic', params)
    if (params.frameloop === 'always') await rig.page.waitForTimeout(300)
    else await rig.waitIdle()
    await rig.nextFrame()
    expectAligned(await rig.snapshot(), 'at rest')

    await rig.startRecording({ align: true })
    await rig.wheel(120, { times: 8, interval: 40 })
    await rig.page.waitForTimeout(100)
    if (params.frameloop === 'always') await rig.waitScrollEnd()
    else await rig.waitIdle()
    const frames = await rig.stopRecording()
    expect(frames.filter((f) => f.align?.length).length).toBeGreaterThan(10)
    expectAligned(frames, 'scrolling')
  })
}

test('realigns after the window is resized', async ({ rig }) => {
  await rig.open('basic')
  await rig.scrollTo(900, { immediate: true })
  await rig.waitIdle()
  await rig.page.setViewportSize({ width: 1000, height: 600 })
  await rig.page.waitForFunction(() => document.querySelector('canvas')!.height === 600, null, { polling: 50 })
  await rig.waitIdle(400)
  expectAligned(await rig.snapshot())
  await rig.page.setViewportSize({ width: 1400, height: 800 })
  await rig.page.waitForFunction(() => document.querySelector('canvas')!.height === 800, null, { polling: 50 })
  await rig.waitIdle(400)
  expectAligned(await rig.snapshot())
})

test('realigns after content above changes the page height (reflow)', async ({ rig }) => {
  await rig.open('basic')
  await rig.scrollTo(600, { immediate: true })
  await rig.waitIdle()
  const offset = () => rig.eval(() => document.querySelector('#box1')!.getBoundingClientRect().top + window.scrollY)
  const before = await offset()
  await rig.set({ spacer: 137 })
  await rig.page.waitForTimeout(100)
  await rig.waitIdle()
  // the box moved down the document (Chrome's scroll anchoring may keep it in place on screen)
  expect(await offset()).toBeCloseTo(before + 137, 0)
  expectAligned(await rig.snapshot())
})

test('an element moved into view by a layout change is drawn without scrolling', async ({ rig }) => {
  // box0 starts below the fold, then content above it collapses
  await rig.open('basic', { spacer: 800 })
  await rig.waitIdle()
  expect((await rig.rect('#box0')).top).toBeGreaterThan(720)
  await rig.set({ spacer: 0 })
  await rig.page.waitForTimeout(100)
  await rig.waitIdle()
  const box0 = (await rig.snapshot()).find((r) => r.id === 'box0')
  expect(box0, 'box0 measured').toBeTruthy()
  expect(box0!.missing, 'box0 drawn').toBeFalsy()
  expect(box0!.err).toBeLessThanOrEqual(ALIGN_TOLERANCE)
})
