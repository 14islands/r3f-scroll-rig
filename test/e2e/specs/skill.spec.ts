// The examples of the agent skill (skills/r3f-scroll-rig/examples) are copied into real sites: they have to work as they
// are. This looks at screenshots, because the examples don't use the harness' canvas.
import { devices, type Page } from '@playwright/test'
import { test, expect } from '../helpers'

type Box = { left: number; right: number; top: number; bottom: number } | null

/** Bounding box of the pixels on screen where one channel stands out (0 red, 1 green, 2 blue) */
async function find(page: Page, channel: number): Promise<Box> {
  const shot = (await page.screenshot({ scale: 'css' })).toString('base64')
  return page.evaluate(
    async ([shot, channel]) => {
      const img = new Image()
      img.src = 'data:image/png;base64,' + shot
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.width
      canvas.height = img.height
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(img, 0, 0)
      const { data, width, height } = ctx.getImageData(0, 0, img.width, img.height)
      const box = { left: width, right: 0, top: height, bottom: 0 }
      for (let i = 0; i < width * height; i++) {
        const [a, b] = [0, 1, 2].filter((c) => c !== channel).map((c) => data[i * 4 + c])
        if (data[i * 4 + (channel as number)] < 60 || a > 40 || b > 40) continue
        const [x, y] = [i % width, Math.floor(i / width)]
        box.left = Math.min(box.left, x)
        box.right = Math.max(box.right, x + 1)
        box.top = Math.min(box.top, y)
        box.bottom = Math.max(box.bottom, y + 1)
      }
      return box.right ? box : null
    },
    [shot, channel] as const
  )
}
const [RED, GREEN, BLUE] = [0, 1, 2]

async function open(page: Page) {
  // the examples keep the default that can turn software WebGL away
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext as any
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, attributes: any) {
      return getContext.call(this, type, attributes && { ...attributes, failIfMajorPerformanceCaveat: false })
    } as any
  })
  await page.goto('/?scenario=skill')
  await expect.poll(() => find(page, BLUE)).not.toBeNull()
}

const scrollTo = (page: Page, y: number) => page.evaluate((y) => window.scrollTo(0, y), y)

/** PinnedScene: centered on the pinned element before, during and after it sticks, moving with the progress */
async function checkPinned(page: Page) {
  const { height, width } = page.viewportSize()!
  const start = await page.evaluate(() => {
    const area = document.querySelector('#title')!.closest('section')!
    return area.getBoundingClientRect().top + window.scrollY
  })
  for (const [offset, y, progress] of [
    [-height * 0.3, height * 0.8, 0],
    [height * 0.1, height * 0.5, 0.1],
    [height * 0.9, height * 0.5, 0.9],
    [height * 1.3, height * 0.2, 1],
  ]) {
    await scrollTo(page, Math.round(start + offset))
    const x = width / 2 + (progress - 0.5) * width * 0.5
    await expect
      .poll(async () => {
        const box = await find(page, GREEN)
        // the lower edge is on screen in all of them
        return (
          box &&
          Math.max(Math.abs(box.bottom - Math.min(height, y + height * 0.1)), Math.abs((box.left + box.right) / 2 - x))
        )
      })
      .toBeLessThanOrEqual(2)
  }
}

async function check(page: Page) {
  await open(page)

  // WebGLImage: the mesh fills the element, and the <img> is hidden
  const image = (await page.locator('.image').boundingBox())!
  const [top, bottom] = [(await find(page, RED))!, (await find(page, BLUE))!]
  expect(Math.abs(top.top - image.y)).toBeLessThanOrEqual(1.5)
  expect(Math.abs(top.left - image.x)).toBeLessThanOrEqual(1.5)
  expect(Math.abs(bottom.bottom - image.y - image.height)).toBeLessThanOrEqual(1.5)
  expect(Math.abs(bottom.right - image.x - image.width)).toBeLessThanOrEqual(1.5)
  await expect(page.locator('.image img')).toHaveCSS('visibility', 'hidden')

  await checkPinned(page)
  await page.evaluate(() => window.__rig.set({ ownCamera: true }))
  await checkPinned(page)
  const { height } = page.viewportSize()!
  // ModelViewer: draws in its element, and new props reach the canvas
  await page.locator('#model').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await expect.poll(() => find(page, RED)).not.toBeNull()
  await page.locator('#recolor').evaluate((el: HTMLElement) => el.click())
  await expect.poll(async () => !!(await find(page, BLUE)) && !(await find(page, RED))).toBe(true)

  // Openings: red above the middle of the screen and blue below, wherever the openings are
  const openings = await page.evaluate(
    () => document.querySelector('#openings')!.getBoundingClientRect().top + window.scrollY
  )
  for (const offset of [0.1, 0.4, 0.7]) {
    await scrollTo(page, Math.round(openings + height * offset))
    await expect
      .poll(async () => {
        const [red, blue] = [await find(page, RED), await find(page, BLUE)]
        return red && blue && Math.max(Math.abs(red.bottom - height / 2), Math.abs(blue.top - height / 2))
      })
      .toBeLessThanOrEqual(12) // the photo is a few px, enlarged: the edge is soft
  }
}

test('the examples of the agent skill fall back to HTML without WebGL', async ({ rig }) => {
  rig.allowErrors.push(/WebGL/)
  await rig.page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = (() => null) as any
  })
  await rig.page.goto('/?scenario=skill')
  await expect(rig.page.locator('.image img')).toBeVisible()
  await expect(rig.page.getByText('What people see without WebGL')).toBeVisible()
})

test('the examples of the agent skill show HTML while the WebGL context is lost', async ({ rig }) => {
  const { page } = rig
  await open(page)
  await page.evaluate(() => {
    const gl = document.querySelector<HTMLCanvasElement>('#ScrollRig-canvas canvas')!.getContext('webgl2')!
    const ext = gl.getExtension('WEBGL_lose_context')!
    ;(window as any).restore = () => ext.restoreContext()
    ext.loseContext()
  })
  await expect(page.locator('.image img')).toBeVisible()
  await page.evaluate(() => (window as any).restore())
  await expect(page.locator('.image img')).toBeHidden()
  await expect.poll(() => find(page, RED)).not.toBeNull() // without a scroll
})

test('the examples of the agent skill work on a desktop', async ({ rig }) => {
  await check(rig.page)
})

test.describe('on a phone', () => {
  const { defaultBrowserType, ...phone } = devices['iPhone 13']
  test.use({ ...phone, deviceScaleFactor: 1 })

  test('the examples of the agent skill work, with a canvas that scrolls with the page', async ({ rig }) => {
    await check(rig.page)
    await expect(rig.page.locator('#ScrollRig-canvas')).toHaveCSS('position', 'sticky')
  })
})
