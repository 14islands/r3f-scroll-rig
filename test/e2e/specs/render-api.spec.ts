// useScrollRig render API: requestRender() layers and preloadScene().
import { test, expect, renderPasses, globalPasses } from '../helpers'

test('requestRender([1]) adds layer 1 to the global pass', async ({ rig }) => {
  await rig.open('render-api')
  await rig.waitIdle()
  await rig.nextFrame()
  let frame = await rig.lastFrame()
  expect(globalPasses(frame)).toHaveLength(1)
  expect(globalPasses(frame)[0].layers).toBe(0b01)
  expect((await rig.measure('#layer0', '#ff0000')).missing).toBeFalsy()
  expect((await rig.measure('#layer1', '#00ff00')).missing, 'layer 1 not rendered').toBe(true)

  await rig.set({ layer1: true })
  await rig.waitIdle()
  frame = await rig.lastFrame()
  expect(globalPasses(frame)[0].layers).toBe(0b11)
  expect((await rig.measure('#layer1', '#00ff00')).err).toBeLessThanOrEqual(1.5)
  expect((await rig.measure('#layer0', '#ff0000')).err).toBeLessThanOrEqual(1.5)
})

test('preloadScene renders everything once, clears, then renders the visible frame', async ({ rig }) => {
  await rig.open('render-api')
  await rig.waitIdle()
  await rig.startRecording()
  await rig.eval(() => window.__rig.values.preload())
  await rig.waitIdle()
  const frames = await rig.stopRecording()
  const preloadFrame = frames.find((f) => f.passes.some((p) => p.kind === 'clear'))!
  expect(preloadFrame, 'frame with the preload').toBeTruthy()
  const [preload, clear] = preloadFrame.passes
  // all layer 0 meshes are drawn, offscreen ones too (frustum culling and visibility disabled)
  expect(preload).toMatchObject({ kind: 'render', scene: 'global', scissor: false, calls: 2 })
  expect(clear.kind).toBe('clear')
  expect(await rig.events('preloaded')).toHaveLength(1)
  // a regular frame follows with only the visible mesh
  const last = frames.at(-1)!
  expect(renderPasses(last)).toHaveLength(1)
  expect(last.calls).toBe(1)
  expect((await rig.measure('#layer0', '#ff0000')).err).toBeLessThanOrEqual(1.5)
  // offscreen content is hidden again
  expect(await rig.eval(() => window.__rig.objects.offscreen.parent.visible)).toBe(false)
})
