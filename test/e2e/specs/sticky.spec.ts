// StickyScrollScene and useStickyScene: `position: sticky` elements in the layouts they turn up in.
import { test, expect, expectAligned, near, Rig } from '../helpers'

const VH = 720

/** Where the browser holds the element: scroll positions, read from the DOM alone */
const edges = (rig: Rig) =>
  rig.eval(async () => {
    const el = [...document.querySelectorAll<HTMLElement>('#first, #full')].find(
      (el) => getComputedStyle(el).position === 'sticky'
    )
    if (!el) return null
    const before = scrollY
    const top = parseFloat(getComputedStyle(el).top)
    const holds: number[] = []
    for (let y = 0; y < document.documentElement.scrollHeight - innerHeight; y += 2) {
      scrollTo(0, y)
      if (Math.abs(el.getBoundingClientRect().top - top) < 0.5) holds.push(y)
    }
    scrollTo(0, before)
    return { start: holds[0], end: holds[holds.length - 1] }
  })
const values = (rig: Rig, name: string) => rig.eval((name) => window.__rig.values[name], name)
const at = async (rig: Rig, y: number) => {
  await rig.scrollTo(y, { immediate: true })
  await rig.waitIdle(100)
}

for (const layout of ['full', 'box', 'heading', 'padded', 'absolute', 'percent', 'classed']) {
  test(`StickyScrollScene, ${layout}: on its element everywhere, and pinned from 0 to 1`, async ({ rig }) => {
    await rig.open('sticky', { layout })
    await rig.waitIdle()
    const { start, end } = (await edges(rig))!
    expect(end - start).toBeGreaterThan(300)

    const frames = await rig.record(() => rig.scrollTo(end + 300, { duration: 1.5 }), { align: true })
    expect(frames.length).toBeGreaterThan(20)
    expectAligned(frames)

    const area = await rig.rect('#area')
    const areaTop = area.top + (await rig.eval(() => scrollY))
    for (const [y, pinned] of [
      [start - 60, 0],
      [start, 0],
      [start + (end - start) / 4, 0.25],
      [(start + end) / 2, 0.5],
      [end, 1],
      [end + 60, 1],
    ]) {
      await at(rig, y)
      expectAligned(await rig.snapshot(), `at ${y}`)
      const state = await values(rig, 'childState')
      expect(state.pinned, `pinned at ${y}`).toBeCloseTo(pinned, 2)
      // of the whole area, like before there was `pinned`
      expect(state.progress, `progress at ${y}`).toBeCloseTo((VH - (areaTop - y)) / (VH + area.height), 3)
    }
  })
}

test('StickyScrollScene with fillViewport covers the window while it sticks', async ({ rig }) => {
  await rig.open('sticky', { layout: 'box', fill: true })
  await rig.waitIdle()
  const areaTop = 600
  for (const [y, top, pinned] of [
    [areaTop - 200, 200, 0],
    [areaTop, 0, 0],
    [areaTop + 390, 0, 0.5],
    [areaTop + 780, 0, 1],
    [areaTop + 980, -200, 1],
  ]) {
    await at(rig, y)
    const {
      x,
      y: meshY,
      scale,
    } = await rig.eval(() => {
      const mesh: any = window.__rig.objects.first
      mesh.updateWorldMatrix(true, false)
      const e = mesh.matrixWorld.elements
      return { x: e[12], y: e[13], scale: [e[0], e[5]] }
    })
    expect(scale).toEqual([await rig.eval(() => document.documentElement.clientWidth), VH])
    expect(x).toBeCloseTo(0, 0)
    expect(VH / 2 - meshY - VH / 2, `top at ${y}`).toBeCloseTo(top, 0)
    expect((await values(rig, 'childState')).pinned, `pinned at ${y}`).toBeCloseTo(pinned, 2)
  }
})

for (const layout of ['static', 'short']) {
  test(`StickyScrollScene, ${layout}: an element that never sticks scrolls with the page`, async ({ rig }) => {
    await rig.open('sticky', { layout })
    await rig.waitIdle()
    for (const y of [0, 300, 700]) {
      await at(rig, y)
      expectAligned(await rig.snapshot(), `at ${y}`)
    }
  })
}

for (const via of ['meshes', 'viewport']) {
  test(`useStickyScene, ${via}: on their elements in every frame`, async ({ rig }) => {
    await rig.open('sticky', { via })
    await rig.waitIdle()
    const { start, end } = (await edges(rig))!
    const frames = await rig.record(() => rig.scrollTo(end + 200, { duration: 1.5 }), { align: true })
    expect(frames.length).toBeGreaterThan(20)
    expectAligned(frames)
    const names = via === 'meshes' ? ['first', 'second'] : ['first']
    for (const [y, pinned] of [
      [start - 60, 0],
      [(start + end) / 2, 0.5],
      [end + 60, 1],
    ]) {
      await at(rig, y)
      const results = await rig.snapshot()
      expect(results.length).toBe(names.length)
      expectAligned(results, `at ${y}`)
      for (const name of names) {
        const state = await values(rig, name)
        const rect = await rig.rect('#' + name)
        expect(state.pinned, `${name} pinned at ${y}`).toBeCloseTo(pinned, 2)
        expect(near(state.top, rect.top, 0.6), `${name} bounds at ${y}: ${state.top}, ${rect.top}`).toBe(true)
        expect(near(state.position[1], VH / 2 - rect.top - rect.height / 2, 0.6), `${name} position at ${y}`).toBe(true)
      }
      if (via === 'viewport') expect((await values(rig, 'childState')).pinned).toBeCloseTo(pinned, 2)
    }
  })
}

test('measured again while it sticks: the page above got longer, the window smaller', async ({ rig }) => {
  await rig.open('sticky', { layout: 'heading' })
  await rig.waitIdle()
  const { start, end } = (await edges(rig))!
  await at(rig, (start + end) / 2)
  const style = await rig.eval(() => document.querySelector('#first')!.getAttribute('style'))

  await rig.set({ extra: 100 })
  await rig.eval(() => window.__rig.store.getState().requestReflow())
  await rig.waitIdle()
  expectAligned(await rig.snapshot(), 'longer page')
  const y = await rig.eval(() => scrollY)
  expect((await values(rig, 'childState')).pinned).toBeCloseTo((y - start - 100) / (end - start), 2)

  await rig.page.setViewportSize({ width: 900, height: 600 })
  await rig.waitIdle()
  expectAligned(await rig.snapshot(), 'smaller window')
  // nothing left behind on the element, and the page didn't jump
  expect(await rig.eval(() => document.querySelector('#first')!.getAttribute('style'))).toBe(style)
  expect(await rig.eval(() => scrollY)).toBe(y)
})
