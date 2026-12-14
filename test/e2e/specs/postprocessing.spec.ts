// Post processing with globalRender={false} and a three.js EffectComposer (color invert).
import { test, expect, expectAligned, renderPasses } from '../helpers'

test('composited output is aligned on every frame while scrolling', async ({ rig }) => {
  await rig.open('post')
  await rig.waitIdle()
  // data-gl colors are inverted: this only passes if the composer output is on screen
  expectAligned(await rig.snapshot(), 'at rest')
  const frames = await rig.record(() => rig.wheel(120, { times: 10, interval: 40 }), { align: true })
  expect(frames.length).toBeGreaterThan(20)
  expectAligned(frames, 'scrolling')
})

test('each frame renders the scene into a target once, then one fullscreen pass to screen', async ({ rig }) => {
  await rig.open('post')
  await rig.waitIdle()
  const frames = await rig.record(() => rig.wheel(120, { times: 3, interval: 40 }))
  expect(frames.length).toBeGreaterThan(10)
  for (const frame of frames) {
    const passes = renderPasses(frame)
    expect(passes, `frame ${frame.i}`).toHaveLength(2)
    expect(passes[0]).toMatchObject({ scene: 'global', target: true })
    expect(passes[1]).toMatchObject({ scene: 'object', target: false })
  }
  expect(await rig.counter('composer')).toBeGreaterThanOrEqual(frames.length)
})

test('renders nothing while idle', async ({ rig }) => {
  await rig.open('post')
  await rig.waitIdle()
  const before = await rig.frameCount()
  await rig.page.waitForTimeout(800)
  expect(await rig.frameCount()).toBe(before)
})
