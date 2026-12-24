// Native touch scrolling with `scrollWithPage` and `overscan` on the GlobalCanvas.
// The browser's compositor scrolls the page without waiting for the main thread, so these tests look at what it put on
// screen (a screencast), not at the drawing buffer.
import type { Page } from '@playwright/test'
import { test, expect, expectAligned } from '../helpers'

const WIDTH = 390
const HEIGHT = 700

test.use({ viewport: { width: WIDTH, height: HEIGHT }, hasTouch: true, isMobile: true })

type Shot = { dom: number[]; gl: number[] }

/** Drag a finger up the screen, let go, and return the edges of the DOM and GL halves in every frame on screen */
async function swipe(page: Page, from = HEIGHT - 100, to = 40): Promise<Shot[]> {
  const cdp = await page.context().newCDPSession(page)
  const images: string[] = []
  cdp.on('Page.screencastFrame', (frame) => {
    images.push(frame.data)
    cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => {})
  })
  await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 })
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', y = 0) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 200, y }] })
  await touch('touchStart', from)
  for (let y = from; y > to; y -= 20) {
    touch('touchMove', y).catch(() => {}) // a slow page answers late: keep moving like a finger does
    await page.waitForTimeout(16)
  }
  await touch('touchEnd')
  await page.waitForTimeout(1200) // momentum
  await cdp.send('Page.stopScreencast')
  await cdp.detach()

  return page.evaluate(
    async ([images, width]) => {
      const shots = []
      for (const data of images as string[]) {
        const img = new Image()
        img.src = 'data:image/png;base64,' + data
        await img.decode()
        const canvas = document.createElement('canvas')
        canvas.width = img.width
        canvas.height = img.height
        const ctx = canvas.getContext('2d')!
        ctx.drawImage(img, 0, 0)
        const scale = img.width / (width as number)
        // rows where a column changes to or from a color
        const edges = (x: number, channel: number) => {
          const px = ctx.getImageData(Math.round(x * scale), 0, 1, img.height).data
          const rows: number[] = []
          let inside = false
          for (let y = 0; y < img.height; y++) {
            const on = px[y * 4 + channel] > 200 && px[y * 4 + (1 - channel)] < 80
            if (on !== inside) rows.push(y / scale)
            inside = on
          }
          return rows
        }
        shots.push({ dom: edges(100, 1), gl: edges(220, 0) })
      }
      return shots
    },
    [images, WIDTH] as const
  )
}

/** Distance between the DOM and GL halves of the box closest to the middle of the screen */
function gap({ dom, gl }: Shot) {
  const middle = dom.reduce((a, b) => (Math.abs(b - HEIGHT / 2) < Math.abs(a - HEIGHT / 2) ? b : a), Infinity)
  return Math.min(...gl.map((edge) => Math.abs(edge - middle)))
}

test('meshes stay on their elements while the compositor scrolls', async ({ rig }) => {
  // a slow frame: the page moves several times before the canvas is drawn again
  await rig.open('touch', { page: true, overscan: 0.25, frameMs: 50 })
  await rig.waitIdle()
  const shots = await swipe(rig.page)
  expect(await rig.eval(() => window.scrollY)).toBeGreaterThan(400)
  expect(shots.length).toBeGreaterThan(8)
  expect(Math.max(...shots.map(gap))).toBeLessThanOrEqual(1.5)
})

test('a fixed canvas (default) trails behind, and catches up at rest', async ({ rig }) => {
  await rig.open('touch', { frameMs: 50 })
  await rig.waitIdle()
  const shots = await swipe(rig.page)
  // makes sure the measurement above can see the difference
  expect(Math.max(...shots.map(gap))).toBeGreaterThan(5)
  await rig.waitIdle()
  expectAligned(await rig.snapshot())
})

for (const scenario of ['touch', 'viewport', 'basic'] as const) {
  test(`${scenario}: aligned with overscan, at rest and at the end of the page`, async ({ rig }) => {
    await rig.open(scenario, { page: true, overscan: 0.25 })
    await rig.waitIdle()
    expectAligned(await rig.snapshot())
    const height = await rig.eval(() => document.documentElement.scrollHeight)
    for (const y of [430, 1e6]) {
      await rig.scrollTo(y, { immediate: true })
      await rig.waitIdle()
      // the last rows of a scenario can be above the fold at the end of the page: nothing to measure there
      const results = await rig.snapshot()
      if (results.length) expectAligned(results, `at ${y}`)
    }
    // the canvas reaches past the end of the page there: it must not make the page longer
    expect(await rig.eval(() => document.documentElement.scrollHeight)).toBe(height)
    const canvas = await rig.rect('#ScrollRig-canvas')
    expect(canvas.top).toBeCloseTo(-HEIGHT * 0.25, 0)
    expect(canvas.height).toBeCloseTo(HEIGHT * 1.5, 0)
  })
}

/** Swipe over the points where the sticky section starts and stops to hold still */
async function swipeOverEdges(page: Page, scrollTo: (y: number) => Promise<unknown>) {
  const shots: Shot[] = []
  for (const y of [600 - 250, 2100 - 250]) {
    await scrollTo(y)
    await page.waitForTimeout(400)
    shots.push(...(await swipe(page)))
  }
  return shots
}

test('holdCanvas: the canvas stops and starts together with a sticky section', async ({ rig }) => {
  await rig.open('touch', { page: true, overscan: 0.25, frameMs: 50, sticky: true, hold: true })
  await rig.waitIdle()
  const shots = await swipeOverEdges(rig.page, (y) => rig.scrollTo(y, { immediate: true }))
  expect(shots.length).toBeGreaterThan(16)
  // no blinks: the mesh is in every frame the browser showed, on its element
  expect(shots.filter((shot) => shot.dom.length && !shot.gl.length)).toEqual([])
  expect(Math.max(...shots.filter((shot) => shot.dom.length).map(gap))).toBeLessThanOrEqual(1.5)
})

test('without holdCanvas the canvas moves on while a sticky section holds still', async ({ rig }) => {
  await rig.open('touch', { page: true, overscan: 0.25, frameMs: 50, sticky: true })
  await rig.waitIdle()
  const shots = await swipeOverEdges(rig.page, (y) => rig.scrollTo(y, { immediate: true }))
  // makes sure the test above can see the difference
  expect(Math.max(...shots.filter((shot) => shot.dom.length && shot.gl.length).map(gap))).toBeGreaterThan(5)
})

test('holdCanvas moves nothing on screen, wherever the page is', async ({ rig }) => {
  await rig.open('touch', { page: true, overscan: 0.25, sticky: true, hold: true })
  const height = await rig.eval(() => document.documentElement.scrollHeight)
  for (const everywhere of [false, true, false]) {
    await rig.set({ everywhere })
    for (const y of [0, 599, 1400, 2101, 3000, 1e6]) {
      await rig.scrollTo(y, { immediate: true })
      await rig.waitIdle()
      expect((await rig.rect('#ScrollRig-canvas')).top, `at ${y}`).toBeCloseTo(-HEIGHT * 0.25, 0)
    }
    expect(await rig.eval(() => document.documentElement.scrollHeight)).toBe(height)
  }
})

test('scrollWithPage can change while the canvas is mounted', async ({ rig }) => {
  await rig.open('touch', { overscan: 0.25 })
  await rig.scrollTo(500, { immediate: true })
  await rig.waitIdle()
  const position = () => rig.eval(() => getComputedStyle(document.querySelector('#ScrollRig-canvas')!).position)
  for (const page of [true, false, true]) {
    await rig.set({ page })
    await rig.waitIdle()
    expect(await position()).toBe(page ? 'sticky' : 'fixed')
    expect((await rig.rect('#ScrollRig-canvas')).top).toBeCloseTo(-HEIGHT * 0.25, 0)
    expectAligned(await rig.snapshot(), `scrollWithPage=${page}`)
  }
})

test('taps hit the mesh under the finger with overscan', async ({ rig }) => {
  await rig.open('touch', { page: true, overscan: 0.25 })
  await rig.scrollTo(250, { immediate: true })
  await rig.waitIdle()
  const row = await rig.rect('#row1')
  // close to the bottom edge: a canvas mapped to the window would miss it
  await rig.page.touchscreen.tap(row.left + 60, row.bottom - 8)
  await rig.page.touchscreen.tap(row.left + 60, row.bottom + 30)
  expect((await rig.events('click')).map((e) => e.i)).toEqual([1])
})

test('StickyScrollScene and ParallaxScrollScene use the viewport, not the taller canvas', async ({ rig }) => {
  await rig.open('powerups', { which: 'sticky', page: true, overscan: 0.25 })
  await rig.waitIdle()
  for (const y of [300, 1200, 2300]) {
    await rig.scrollTo(y, { immediate: true })
    await rig.waitIdle()
    expectAligned(await rig.snapshot(), `at ${y}`)
  }
})
