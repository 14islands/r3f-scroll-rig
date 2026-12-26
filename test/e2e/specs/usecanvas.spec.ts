// UseCanvas / useCanvas: tunneling props into the canvas and persistent meshes shared between pages.
import { test, expect, expectAligned, Rig } from '../helpers'

const center = async (rig: Rig, selector: string) => {
  const r = await rig.rect(selector)
  return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)] as const
}
const colorAt = async (rig: Rig, selector: string) => {
  const [x, y] = await center(rig, selector)
  return rig.pixel(x, y)
}

test.describe('prop tunneling', () => {
  test('element child updates on prop change without remounting', async ({ rig }) => {
    await rig.open('tunnel')
    await rig.waitIdle()
    expect(await colorAt(rig, '#tunnel')).toEqual([255, 0, 0, 255])
    const renders = await rig.counter('render:tunnel-mesh')

    const before = await rig.frameCount()
    await rig.set({ color: '#00ff00' })
    await rig.waitIdle()
    expect(await rig.frameCount(), 'a frame was rendered for the change').toBeGreaterThan(before)
    expect(await colorAt(rig, '#tunnel')).toEqual([0, 255, 0, 255])
    expect(await rig.value('tunnelColor')).toBe('#00ff00')
    expect(await rig.counter('render:tunnel-mesh')).toBeGreaterThan(renders)
    expect(await rig.counter('mount:tunnel-mesh')).toBe(1)
    expect(await rig.counter('unmount:tunnel-mesh')).toBe(0)
  })

  // R3F 9 only requests a frame for props it applies itself (R3F 8 did for every re-render). A child that writes a
  // uniform in an effect kept showing the old value until something else rendered, a scroll for instance
  test('a prop the child uses in an effect shows without scrolling', async ({ rig }) => {
    await rig.open('tunnel', { effect: true })
    await rig.waitIdle()
    expect(await colorAt(rig, '#effect')).toEqual([0, 255, 255, 255])
    await rig.set({ effectColor: '#ff0000' })
    await rig.waitIdle()
    expect(await colorAt(rig, '#effect')).toEqual([255, 0, 0, 255])
    const before = await rig.frameCount()
    await rig.page.waitForTimeout(500)
    expect(await rig.frameCount(), 'then idle again').toBe(before)
  })

  test('ScrollScene passes unknown props through to its child', async ({ rig }) => {
    await rig.open('tunnel')
    await rig.waitIdle()
    expect(await rig.value('scrollSceneExtra')).toBe('first')
    await rig.set({ sceneProp: 'second' })
    await rig.waitIdle()
    expect(await rig.value('scrollSceneExtra')).toBe('second')
  })

  test('function child receives scroll rig state and tunneled props', async ({ rig }) => {
    await rig.open('tunnel')
    await rig.waitIdle()
    const received = await rig.value<Record<string, string>>('fnReceived')
    expect(received).toMatchObject({
      track: 'object',
      color: 'string',
      inactive: 'boolean',
      isCanvasAvailable: 'boolean',
      hasSmoothScrollbar: 'boolean',
      scaleMultiplier: 'number',
      debug: 'boolean',
      requestRender: 'function',
      renderScissor: 'function',
      renderViewport: 'function',
      preloadScene: 'function',
      reflow: 'function',
    })
    expect(await colorAt(rig, '#fn')).toEqual([0, 255, 0, 255])
    await rig.set({ fnColor: '#ff00ff' })
    await rig.waitIdle()
    expect(await colorAt(rig, '#fn')).toEqual([255, 0, 255, 255])
    expect(await rig.counter('mount:fn-mesh')).toBe(1)
  })

  test('useCanvas() returns a setter that updates the canvas child', async ({ rig }) => {
    await rig.open('tunnel')
    await rig.waitIdle()
    expect(await colorAt(rig, '#hook')).toEqual([0, 0, 255, 255])
    await rig.eval(() => window.__rig.values.setHookColor('#ffff00'))
    await rig.waitIdle()
    expect(await colorAt(rig, '#hook')).toEqual([255, 255, 0, 255])
    expect(await rig.counter('mount:hook-mesh')).toBe(1)
  })

  test('a tracked element resized by a prop realigns after reflow()', async ({ rig }) => {
    await rig.open('tunnel')
    await rig.waitIdle()
    await rig.set({ width: 380 })
    // reflow after React committed the new layout
    await rig.page.waitForFunction(() => document.querySelector('#tunnel')!.getBoundingClientRect().width === 380)
    await rig.eval(() => window.__rig.store.getState().requestReflow())
    await rig.waitIdle()
    expect((await rig.measure('#tunnel')).gl?.right).toBeCloseTo(460, 0)
    expectAligned(await rig.snapshot())
  })
})

test.describe('persistent meshes (shared UseCanvas id)', () => {
  const hero = (rig: Rig) => rig.value<{ id: number; inactive: boolean; trackId: string }>('hero')
  const children = (rig: Rig) => rig.eval(() => window.__rig.store.getState().canvasChildren.hero ?? null)

  test('follows the new tracker without remounting', async ({ rig }) => {
    await rig.open('persist')
    await rig.waitIdle()
    expectAligned(await rig.snapshot(), 'page a')
    const first = await hero(rig)
    expect(first.trackId).toBe('a')

    await rig.set({ page: 'b' })
    await rig.waitIdle()
    expectAligned(await rig.snapshot(), 'page b')
    expect((await rig.measure('#b')).gl).toMatchObject({ top: 360, bottom: 660, left: 640, right: 840 })
    expect(await hero(rig)).toMatchObject({ id: first.id, inactive: false, trackId: 'b' })
    expect(await rig.counter('mount:hero')).toBe(1)
    expect(await rig.counter('unmount:hero')).toBe(0)
  })

  test('dispose={false}: stays mounted but inactive with no tracker, resumes with the next one', async ({ rig }) => {
    await rig.open('persist')
    await rig.waitIdle()
    const { id } = await hero(rig)

    await rig.set({ page: 'none' })
    await rig.waitIdle()
    expect(await hero(rig)).toMatchObject({ id, inactive: true })
    expect(await children(rig)).toMatchObject({ instances: 0, props: { inactive: true } })
    expect(await rig.counter('unmount:hero')).toBe(0)
    // the inactive mesh hides itself: its last image (page a) is gone from the canvas
    expect(await rig.pixel(250, 200)).toEqual([0, 0, 0, 0])

    await rig.set({ page: 'b' })
    await rig.waitIdle()
    expect(await hero(rig)).toMatchObject({ id, inactive: false, trackId: 'b' })
    expectAligned(await rig.snapshot())
    expect(await rig.counter('mount:hero')).toBe(1)
  })

  test('the last visible mesh hiding clears it from the canvas', async ({ rig }) => {
    await rig.open('persist')
    await rig.set({ page: 'b' })
    await rig.waitIdle()
    expect(await rig.pixel(740, 510)).toEqual([255, 0, 255, 255])
    await rig.set({ page: 'none' })
    await rig.waitIdle()
    expect(await rig.pixel(740, 510)).toEqual([0, 0, 0, 0])
  })

  test('both pages mounted during a transition share one instance', async ({ rig }) => {
    await rig.open('persist')
    await rig.waitIdle()
    await rig.set({ page: 'ab' })
    await rig.waitIdle()
    expect(await children(rig)).toMatchObject({ instances: 2 })
    await rig.set({ page: 'b' })
    await rig.waitIdle()
    expect(await children(rig)).toMatchObject({ instances: 1 })
    expect(await rig.counter('mount:hero')).toBe(1)
    expectAligned(await rig.snapshot())
  })

  test('dispose (default): unmounts with the last user and clears the canvas', async ({ rig }) => {
    await rig.open('persist', { dispose: true })
    await rig.waitIdle()
    await rig.set({ page: 'none' })
    await rig.waitIdle()
    expect(await children(rig)).toBeNull()
    expect(await rig.counter('unmount:hero')).toBe(1)
    expect(await rig.pixel(250, 200)).toEqual([0, 0, 0, 0])

    await rig.set({ page: 'b' })
    await rig.waitIdle()
    expect(await rig.counter('mount:hero')).toBe(2)
    expectAligned(await rig.snapshot())
  })

  test('dispose (default): switching pages in one render keeps the instance', async ({ rig }) => {
    await rig.open('persist', { dispose: true })
    await rig.waitIdle()
    await rig.set({ page: 'b' })
    await rig.waitIdle()
    expect(await rig.counter('mount:hero')).toBe(1)
    expect(await rig.counter('unmount:hero')).toBe(0)
    expectAligned(await rig.snapshot())
  })
})
