// Server rendering with `scrollWithPage="touch"`. The server doesn't know the device: the browser has to correct the
// canvas while it hydrates, without a mismatch, and before anything is drawn. React runs in development mode here, so a
// mismatch is a console.error, which fails the test.
import { test, expect, Rig } from '../helpers'

const state = (rig: Rig) =>
  rig.eval(() => {
    const el = document.querySelector('#ScrollRig-canvas')!
    const { top, height } = el.getBoundingClientRect()
    return {
      position: getComputedStyle(el).position,
      top: Math.round(top),
      height: Math.round(height),
      smooth: document.documentElement.classList.contains('js-smooth-scrollbar-enabled'),
    }
  })

/** Open the page with its script held back. Returns a function that lets it go */
async function openWithoutScript(rig: Rig) {
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await rig.page.route('**/ssr.js', async (route) => {
    await held
    await route.continue()
  })
  // every position the canvas has had, and whether it could draw by then
  await rig.page.addInitScript(() => {
    const log = ((window as any).positions = [] as [string, boolean][])
    const read = () => {
      const el = document.querySelector('#ScrollRig-canvas')
      const position = el ? getComputedStyle(el).position : ''
      if (position && log.at(-1)?.[0] !== position) log.push([position, !!(window as any).canvasCreated])
    }
    new MutationObserver(read).observe(document, { subtree: true, childList: true, attributes: true })
  })
  await rig.page.goto('/ssr', { waitUntil: 'commit' })
  await expect(rig.page.locator('#ScrollRig-canvas')).toBeAttached()
  return release
}

const positions = (rig: Rig) => rig.eval(() => (window as any).positions as [string, boolean][])
const redPixels = async (rig: Rig, height: number) => {
  const png = (await rig.page.screenshot()).toString('base64')
  return rig.eval(
    async ([png, height]) => {
      const img = new Image()
      img.src = 'data:image/png;base64,' + png
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 1
      const ctx = canvas.getContext('2d')!
      // the middle of every box on screen
      return [...document.querySelectorAll('main > div')]
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.top > 0 && r.bottom < (height as number))
        .map((r) => {
          const scale = img.width / innerWidth
          ctx.drawImage(img, -Math.round((r.left + 75) * scale), -Math.round((r.top + 75) * scale))
          return Array.from(ctx.getImageData(0, 0, 1, 1).data).join()
        })
    },
    [png, height] as const
  )
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true })

  test('the canvas is part of the page before it draws, also when people scroll before the script runs', async ({
    rig,
  }) => {
    const release = await openWithoutScript(rig)
    expect(await state(rig)).toMatchObject({ position: 'fixed', top: 0, height: 700 })
    await rig.eval(() => window.scrollTo(0, 900))
    release()
    await rig.page.waitForFunction(() => (window as any).canvasCreated)
    await expect.poll(() => state(rig)).toEqual({ position: 'sticky', top: -175, height: 1050, smooth: false })
    await expect.poll(() => redPixels(rig, 700)).toEqual(['255,0,0,255', '255,0,0,255'])

    // and it stays that way during a native scroll
    const cdp = await rig.page.context().newCDPSession(rig.page)
    await cdp.send('Input.synthesizeScrollGesture', { x: 200, y: 500, yDistance: -800, speed: 1500 })
    await expect.poll(async () => (await state(rig)).top).toBe(-175)
    expect(await rig.eval(() => window.scrollY)).toBeGreaterThan(1500)
    expect(await positions(rig)).toEqual([
      ['fixed', false],
      ['sticky', false],
    ])
  })
})

test('with a mouse the canvas stays as the server rendered it', async ({ rig }) => {
  const release = await openWithoutScript(rig)
  release()
  await rig.page.waitForFunction(() => (window as any).canvasCreated)
  await expect.poll(() => redPixels(rig, 720)).toContain('255,0,0,255')
  expect(await state(rig)).toEqual({ position: 'fixed', top: 0, height: 720, smooth: false })
  expect(await positions(rig)).toEqual([['fixed', false]])
})
