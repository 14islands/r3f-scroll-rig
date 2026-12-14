// Page transitions (@14islands/react-page-transitions, out-in) with persistent meshes, modeled on a production
// site. See fixtures/scenarios/transitions.tsx.
import { test, expect, expectAligned, Rig, Frame } from '../helpers'

const HERO = '#ff00ff'
const MODEL = '#00ffff'
const FULL = { left: 0, top: 0, width: 1280, height: 720 }

type Params = Record<string, string | number | boolean>

const variants: [string, Params][] = [
  ['demand', { frameloop: 'demand' }],
  ['always', { frameloop: 'always' }],
  // the site updates the tracker by hand on every transition state change: the rig must not need it
  ['demand, no manual tracker update', { frameloop: 'demand', noManualUpdate: true }],
]

for (const [name, params] of variants) {
  const always = params.frameloop === 'always'

  // demand: until nothing renders. always: until Lenis rests, then a few frames
  const settle = async (rig: Rig) => {
    if (!always) return rig.waitIdle()
    await rig.waitScrollEnd()
    await rig.page.waitForTimeout(300)
  }

  const navigate = (rig: Rig, route: string, back = false) =>
    rig.eval(([r, b]) => window.__rig.values.navigate(r, { back: b }), [route, back] as const)

  const waitEntered = (rig: Rig, path: string) =>
    rig.page.waitForFunction(
      (p) => window.__rig.values.transition?.toPath === p && window.__rig.values.transition?.to === 'entered',
      path,
      { polling: 50, timeout: 10_000 }
    )

  /** Load the fixture and wait for the first page to appear (Lenis is stopped until then) */
  const openPage = async (rig: Rig, extra: Params = {}) => {
    await rig.open('transitions', { ...params, ...extra })
    await rig.page.waitForFunction(() => window.__rig.values.transition?.to === 'appeared', null, { polling: 50 })
    await settle(rig)
  }

  /** Navigate and wait until the new page has entered and the canvas settled */
  const go = async (rig: Rig, route: string, back = false) => {
    await navigate(rig, route, back)
    await waitEntered(rig, '/' + route)
    await settle(rig)
  }

  /** Record every frame (with alignment) while navigating */
  const recordNavigation = async (rig: Rig, route: string, back = false): Promise<Frame[]> => {
    await rig.startRecording({ align: true })
    await go(rig, route, back)
    return rig.stopRecording()
  }

  const scrollState = (rig: Rig) =>
    rig.eval(() => ({
      scrollY: window.scrollY,
      lenis: window.__rig.lenis().animatedScroll,
      target: window.__rig.lenis().targetScroll,
      store: window.__rig.store.getState().scroll.y,
    }))

  const ink = (rig: Rig, color: string) => rig.eval(([r, c]) => window.__rig.ink(r, c), [FULL, color] as const)

  /** The color is drawn exactly where the element is and nowhere else */
  const expectOnlyAt = async (rig: Rig, color: string, selector: string) => {
    const r = await rig.rect(selector)
    const found = await ink(rig, color)
    const box = found?.box
    expect(box, `${color} drawn`).toBeTruthy()
    for (const edge of ['left', 'right', 'top', 'bottom'] as const) {
      const expected = Math.max(0, Math.min(edge === 'left' || edge === 'right' ? 1280 : 720, r[edge]))
      expect(Math.abs(box![edge] - expected), `${color} ${edge} at ${selector}`).toBeLessThanOrEqual(1.5)
    }
  }

  const expectNotDrawn = async (rig: Rig, color: string) => {
    expect((await ink(rig, color))?.count, `${color} pixels`).toBe(0)
  }

  /** At rest, one draw call per visible tracked element */
  const expectDrawCalls = async (rig: Rig) => {
    if (!always) await rig.nextFrame()
    const visible = (await rig.snapshot()).length
    expect((await rig.lastFrame()).calls, 'draw calls').toBe(visible)
  }

  const hero = (rig: Rig) => rig.value<{ id: number; trackId: string | null; transitionState: string }>('heroImage')
  const model = (rig: Rig) => rig.value<{ trackId: string | null }>('model')

  test.describe(`page transitions (${name})`, () => {
    test('home to article: meshes hand over, the page starts at the top, aligned in every frame', async ({ rig }) => {
      await openPage(rig)
      await rig.scrollTo(1200, { immediate: true })
      await settle(rig)
      expectAligned(await rig.snapshot(), 'home at 1200')
      await expectOnlyAt(rig, HERO, '#thumb')

      const frames = await recordNavigation(rig, 'a')
      expectAligned(frames, 'during the transition')

      expect(await scrollState(rig)).toEqual({ scrollY: 0, lenis: 0, target: 0, store: 0 })
      expectAligned(await rig.snapshot(), 'article a')
      await expectOnlyAt(rig, HERO, '#hero-a')
      expect(await hero(rig)).toMatchObject({ trackId: 'hero-a', transitionState: 'entered' })
      expect(await model(rig)).toMatchObject({ trackId: 'model-a' })
      await expectDrawCalls(rig)

      // one instance of each persistent mesh for the whole session
      expect(await rig.counter('mount:hero-image')).toBe(1)
      expect(await rig.counter('unmount:hero-image')).toBe(0)
      expect(await rig.counter('mount:model')).toBe(1)
      expect(await rig.counter('unmount:model')).toBe(0)

      const states = (type: string) =>
        rig.events(type).then((events) => events.map((e) => e.state).filter((s) => s !== 'suspended'))
      expect(await states('transition-from')).toEqual(['exit', 'exiting', 'exited'])
      expect(await states('transition-to')).toEqual(['appear', 'appearing', 'appeared', 'enter', 'entering', 'entered'])
    })

    test('Lenis is stopped while the transition runs and scrolls exactly once it has entered', async ({ rig }) => {
      await openPage(rig, { exit: 800, enter: 800 })
      await navigate(rig, 'a')
      await rig.page.waitForFunction(() => window.__rig.values.transition?.from === 'exiting')
      expect((await rig.lenis())!.isStopped).toBe(true)
      await rig.wheel(300)
      await rig.page.waitForTimeout(200)
      expect(await rig.eval(() => window.scrollY), 'wheel while exiting').toBe(0)

      await rig.page.waitForFunction(() => window.__rig.values.transition?.to === 'entering')
      expect((await rig.lenis())!.isStopped).toBe(true)
      await rig.wheel(300)
      await rig.page.waitForTimeout(200)
      expect(await rig.eval(() => window.scrollY), 'wheel while entering').toBe(0)

      await waitEntered(rig, '/a')
      await settle(rig)
      expect((await rig.lenis())!.isStopped).toBe(false)
      const frames = await rig.record(() => rig.wheel(300), { align: true, idle: always ? 0 : 300 })
      if (always) await settle(rig)
      expect(await scrollState(rig)).toEqual({ scrollY: 300, lenis: 300, target: 300, store: 300 })
      expectAligned(frames, 'scrolling after the transition')
      expectAligned(await rig.snapshot(), 'at rest')
    })

    test('back navigation restores the saved position and scrolling continues from there', async ({ rig }) => {
      await openPage(rig)
      await rig.scrollTo(1200, { immediate: true })
      await settle(rig)
      await go(rig, 'a')
      await rig.wheel(300)
      await settle(rig)
      expect((await scrollState(rig)).scrollY).toBe(300)

      const frames = await recordNavigation(rig, 'home', true)
      expectAligned(frames, 'during the transition')
      expect(await scrollState(rig)).toEqual({ scrollY: 1200, lenis: 1200, target: 1200, store: 1200 })
      expectAligned(await rig.snapshot(), 'home restored')
      await expectOnlyAt(rig, HERO, '#thumb')
      await expectDrawCalls(rig)

      await rig.wheel(300)
      await settle(rig)
      expect(await scrollState(rig)).toEqual({ scrollY: 1500, lenis: 1500, target: 1500, store: 1500 })
      expectAligned(await rig.snapshot(), 'after scrolling')
    })

    test('article to article: both persistent meshes follow the new page', async ({ rig }) => {
      await openPage(rig, { route: 'a' })
      await rig.scrollTo(900, { immediate: true })
      await settle(rig)
      expectAligned(await rig.snapshot(), 'article a at 900')
      await expectOnlyAt(rig, MODEL, '#model-a')

      const frames = await recordNavigation(rig, 'b')
      expectAligned(frames, 'during the transition')
      expectAligned(await rig.snapshot(), 'article b')
      await expectOnlyAt(rig, HERO, '#hero-b')
      await expectOnlyAt(rig, MODEL, '#model-b')
      expect(await hero(rig)).toMatchObject({ trackId: 'hero-b' })
      expect(await model(rig)).toMatchObject({ trackId: 'model-b' })
      await expectDrawCalls(rig)
      expect(await rig.counter('mount:hero-image')).toBe(1)
      expect(await rig.counter('mount:model')).toBe(1)
    })

    test('a page without users of the persistent meshes: they stay mounted, draw nothing, and resume', async ({
      rig,
    }) => {
      await openPage(rig, { route: 'a' })
      await go(rig, 'about')
      expectAligned(await rig.snapshot(), 'about')
      await expectNotDrawn(rig, HERO)
      await expectNotDrawn(rig, MODEL)
      await expectDrawCalls(rig)
      // only the pre-rendered users are left
      const users = await rig.eval(() => {
        const children = window.__rig.store.getState().canvasChildren
        return { hero: children.hero?.instances, model: children.model?.instances }
      })
      expect(users).toEqual({ hero: 1, model: 1 })

      await go(rig, 'b')
      expectAligned(await rig.snapshot(), 'article b')
      await expectOnlyAt(rig, HERO, '#hero-b')
      await expectOnlyAt(rig, MODEL, '#model-b')
      expect(await rig.counter('mount:hero-image')).toBe(1)
      expect(await rig.counter('unmount:hero-image')).toBe(0)
    })

    test('direct load of an article: the pre-rendered meshes pick up the page trackers', async ({ rig }) => {
      await openPage(rig, { route: 'b' })
      expectAligned(await rig.snapshot())
      await expectOnlyAt(rig, HERO, '#hero-b')
      await expectOnlyAt(rig, MODEL, '#model-b')
      expect(await model(rig)).toMatchObject({ trackId: 'model-b' })
    })

    test('a re-render of the pre-rendered users does not take the meshes from the page', async ({ rig }) => {
      // the site re-renders its App (and so the pre-rendered users, with a new `track={}`) on every router change
      await openPage(rig, { route: 'b' })
      await rig.set({ tick: 1 })
      await settle(rig)
      expect(await hero(rig)).toMatchObject({ trackId: 'hero-b' })
      expect(await model(rig)).toMatchObject({ trackId: 'model-b' })
      expectAligned(await rig.snapshot(), 'after the re-render')
      await expectOnlyAt(rig, HERO, '#hero-b')

      const frames = await rig.record(() => rig.wheel(200), { align: true, idle: always ? 0 : 300 })
      if (always) await settle(rig)
      expectAligned(frames, 'scrolling')
      await expectOnlyAt(rig, MODEL, '#model-b')
    })

    test('clicking the mesh navigates (raycast through the event source)', async ({ rig }) => {
      await openPage(rig)
      await rig.scrollTo(1200, { immediate: true })
      await settle(rig)
      const r = await rig.rect('#thumb')
      await rig.page.mouse.click(r.left + r.width / 2, r.top + r.height / 2)
      await waitEntered(rig, '/a')
      await settle(rig)
      expect((await rig.events('click')).map((e) => e.trackId)).toEqual(['thumb'])
      expectAligned(await rig.snapshot())
      await expectOnlyAt(rig, HERO, '#hero-a')
    })
  })
}
