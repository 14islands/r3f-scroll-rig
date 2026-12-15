// Render passes and draw calls per frame. Each box is one plane = one draw call, two triangles.
import { test, expect, renderPasses, globalPasses, Rig } from '../helpers'

// boxes intersecting the viewport, or null if an edge is so close to the viewport edge that
// IntersectionObserver and our count could disagree
async function visibleBoxes(rig: Rig) {
  return rig.eval(() => {
    const vh = window.innerHeight
    let count = 0
    for (const el of document.querySelectorAll('.box')) {
      const r = el.getBoundingClientRect()
      if (Math.abs(r.top - vh) < 3 || Math.abs(r.bottom) < 3) return null
      if (r.bottom > 0 && r.top < vh) count++
    }
    return count
  })
}

const positions = [0, 700, 1500, 2600, 3900]

test('one global pass per frame with one draw call per visible mesh', async ({ rig }) => {
  await rig.open('basic')
  for (const y of positions) {
    await rig.scrollTo(y, { immediate: true })
    await rig.waitIdle()
    await rig.nextFrame()
    const visible = await visibleBoxes(rig)
    if (visible === null) continue
    const frame = await rig.lastFrame()
    expect(renderPasses(frame), `passes at ${y}`).toHaveLength(1)
    expect(globalPasses(frame), `global pass at ${y}`).toHaveLength(1)
    expect(frame.calls, `draw calls at ${y}`).toBe(visible)
    expect(frame.triangles, `triangles at ${y}`).toBe(visible * 2)
  }
})

test('no frame renders the global scene twice while scrolling', async ({ rig }) => {
  await rig.open('basic')
  await rig.waitIdle()
  const frames = await rig.record(() => rig.wheel(120, { times: 10, interval: 40 }))
  expect(frames.length).toBeGreaterThan(20)
  for (const frame of frames) {
    expect(renderPasses(frame).length, `frame ${frame.i}`).toBeLessThanOrEqual(1)
    // never more meshes than boxes on screen (+1 for an element that just left)
    expect(frame.calls, `frame ${frame.i}`).toBeLessThanOrEqual(4)
  }
})

test('offscreen meshes are hidden, unless hideOffscreen={false}', async ({ rig }) => {
  await rig.open('basic')
  await rig.waitIdle()
  expect(await rig.eval(() => window.__rig.objects.box11.parent.visible)).toBe(false)
  expect(await rig.eval(() => window.__rig.objects.box0.parent.visible)).toBe(true)

  await rig.open('basic', { showOffscreen: true })
  await rig.waitIdle()
  expect(await rig.eval(() => window.__rig.objects.box11.parent.visible)).toBe(true)
  // three.js frustum culling still keeps them out of the draw calls
  await rig.nextFrame()
  expect((await rig.lastFrame()).calls).toBe(await visibleBoxes(rig))
})

test('scissor mode renders one scissored pass per visible scene and no global pass', async ({ rig }) => {
  await rig.open('basic', { scissor: true })
  await rig.scrollTo(700, { immediate: true })
  await rig.waitIdle()
  await rig.nextFrame()
  const visible = (await visibleBoxes(rig))!
  const frame = await rig.lastFrame()
  const passes = renderPasses(frame)
  expect(globalPasses(frame)).toHaveLength(0)
  expect(passes).toHaveLength(visible)
  for (const pass of passes) {
    expect(pass.scissor).toBe(true)
    expect(pass.scene).toBe('scene')
    expect(pass.calls).toBe(1)
  }
})

test('globalRender={false}: R3F renders the scene once per frame', async ({ rig }) => {
  await rig.open('basic', { globalRender: 0 })
  await rig.waitIdle()
  const frames = await rig.record(() => rig.wheel(120, { times: 4, interval: 40 }))
  expect(frames.length).toBeGreaterThan(10)
  for (const frame of frames) {
    expect(renderPasses(frame), `frame ${frame.i}`).toHaveLength(1)
    expect(globalPasses(frame), `frame ${frame.i}`).toHaveLength(1)
  }
})
