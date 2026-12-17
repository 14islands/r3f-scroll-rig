// ViewportScrollScene: separate scene + camera rendered into a GL viewport over the DOM element.
import { test, expect, expectAligned, renderPasses, globalPasses } from '../helpers'

const configs: [string, Record<string, any>][] = [
  ['perspective', {}],
  ['orthographic', { ortho: true }],
  ['margin 40', { margin: 40 }],
  ['camera fov 20', { fov: 20 }],
]

for (const [name, params] of configs) {
  test(`${name}: aligned at rest and on every frame while scrolling`, async ({ rig }) => {
    await rig.open('viewport', params)
    await rig.waitIdle()
    expectAligned(await rig.snapshot(), 'at rest')
    const frames = await rig.record(() => rig.wheel(120, { times: 10, interval: 40 }), { align: true })
    expect(frames.length).toBeGreaterThan(20)
    expectAligned(frames, 'scrolling')
  })
}

// R3F 9 only injects a portal's size when the parent store changes: a viewport mounted after the canvas settled kept the
// 0x0 size of its first render, so the camera didn't fit the element
for (const [name, params] of [
  ['perspective', {}],
  ['orthographic', { ortho: true }],
] as const) {
  test(`${name}: viewports mounted after the canvas settled are aligned`, async ({ rig }) => {
    await rig.open('viewport', { late: true, ...params })
    await rig.waitIdle()
    await rig.set({ viewports: true })
    await rig.waitIdle()
    expectAligned(await rig.snapshot(), 'after mount')
    const frames = await rig.record(() => rig.wheel(120, { times: 6, interval: 40 }), { align: true })
    expectAligned(frames, 'scrolling')
  })
}

test('one viewport pass per visible scene, inside the element rect, plus the global pass', async ({ rig }) => {
  await rig.open('viewport')
  await rig.waitIdle()
  await rig.nextFrame()
  const frame = await rig.lastFrame()
  const viewportPasses = renderPasses(frame).filter((p) => p.scene === 'scene')
  // vp0 and vp1 are on screen, vp2 is far below
  expect(viewportPasses).toHaveLength(2)
  expect(globalPasses(frame)).toHaveLength(1)
  // GL viewport: origin bottom left
  const vh = 720
  expect(viewportPasses.map((p) => p.viewport)).toEqual(
    expect.arrayContaining([
      [80, vh - 340, 360, 240],
      [520, vh - 680, 300, 260],
    ])
  )
  for (const pass of viewportPasses) expect(pass.scissor).toBe(true)
})

test('margin grows the viewport on all sides', async ({ rig }) => {
  await rig.open('viewport', { margin: 40 })
  await rig.waitIdle()
  await rig.nextFrame()
  const passes = renderPasses(await rig.lastFrame()).filter((p) => p.scene === 'scene')
  expect(passes.map((p) => p.viewport)).toContainEqual([80 - 40, 720 - 340 - 40, 360 + 80, 240 + 80])
})

test('hud clears depth before rendering the viewport', async ({ rig }) => {
  await rig.open('viewport', { hud: true })
  await rig.waitIdle()
  await rig.nextFrame()
  const passes = (await rig.lastFrame()).passes
  const index = passes.findIndex((p) => p.kind === 'render' && p.scene === 'scene')
  expect(index).toBeGreaterThan(0)
  expect(passes[index - 1].kind).toBe('clearDepth')
})

test('pointer events hit meshes inside a viewport, also after scrolling', async ({ rig }) => {
  await rig.open('viewport')
  await rig.waitIdle()
  // vp0: 80,100 360x240. The target mesh covers the upper right quadrant center.
  await rig.page.mouse.click(80 + 180 + 90, 100 + 120 - 60)
  await expect.poll(() => rig.events('click')).toHaveLength(1)
  expect((await rig.events('click'))[0].name).toBe('vp0')
  // lower left quadrant: no mesh there
  await rig.page.mouse.click(80 + 90, 100 + 180)
  await rig.page.waitForTimeout(100)
  expect(await rig.events('click')).toHaveLength(1)

  await rig.scrollTo(300, { immediate: true })
  await rig.waitIdle()
  const r = await rig.rect('#vp1')
  await rig.page.mouse.move(0, 0)
  await rig.page.mouse.click(r.left + r.width * 0.75, r.top + r.height * 0.25)
  await expect.poll(() => rig.events('click')).toHaveLength(2)
  expect((await rig.events('click'))[1].name).toBe('vp1')
})
