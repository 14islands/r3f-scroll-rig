// The rig on WebGPURenderer: `gl` as a function, viewports and scissors measured from the top edge, no ShaderMaterial.
import type { Page } from '@playwright/test'
import { test, expect } from '../helpers'

test.use({
  launchOptions: {
    // WebGPU on the CPU. Without its own Vulkan, the GPU process dies when the canvas is shown
    args: [
      '--enable-unsafe-webgpu',
      '--use-webgpu-adapter=swiftshader',
      '--enable-features=Vulkan',
      '--use-vulkan=swiftshader',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
    ],
  },
})

test.beforeEach(async ({ request }) => {
  const { three } = await (await request.get('/__versions')).json()
  test.skip(Number(three.split('.')[1]) < 171, 'three/webgpu is stable from r171')
})

/** Bounding box of a color in what the browser shows */
async function find(page: Page, rgb: number[]) {
  const png = (await page.screenshot()).toString('base64')
  return page.evaluate(
    async ([png, rgb]) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob())
      const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')!
      ctx.drawImage(image, 0, 0)
      const { data } = ctx.getImageData(0, 0, image.width, image.height)
      let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity]
      for (let i = 0; i < data.length; i += 4) {
        if (rgb.some((v, c) => Math.abs(data[i + c] - v) > 12)) continue
        const x = (i / 4) % image.width
        const y = Math.floor(i / 4 / image.width)
        left = Math.min(left, x)
        right = Math.max(right, x + 1)
        top = Math.min(top, y)
        bottom = Math.max(bottom, y + 1)
      }
      return { left, top, right, bottom }
    },
    [png, rgb] as const
  )
}

const box = (page: Page, id: string) =>
  page.evaluate((id) => {
    const { left, top, right, bottom } = document.getElementById(id)!.getBoundingClientRect()
    return { left, top, right, bottom }
  }, id)

async function expectOn(page: Page, id: string, rgb: number[]) {
  const [mesh, element] = [await find(page, rgb), await box(page, id)]
  for (const side of ['left', 'top', 'right', 'bottom'] as const) {
    expect(Math.abs(mesh[side] - element[side]), `${id} ${side}: ${mesh[side]} on ${element[side]}`).toBeLessThan(1.5)
  }
}

for (const backend of ['webgpu', 'webgl'] as const) {
  test(`${backend} backend: every kind of scene is on its element, at rest and scrolled`, async ({ rig }) => {
    const { page } = rig
    await page.goto(`/webgpu.html${backend === 'webgl' ? '?webgl' : ''}`)
    await page.waitForFunction(() => (window as any).__webgpu.frames > 0)
    await page.waitForTimeout(1500)
    expect(await page.evaluate(() => (window as any).__webgpu.backend)).toBe(backend)

    await expectOn(page, 'scene', [255, 0, 0])
    await expectOn(page, 'scissor', [0, 255, 0])
    await expectOn(page, 'viewport', [0, 0, 255])
    // the debug mesh: hotpink at half opacity on white
    await expectOn(page, 'debug', [255, 180, 218])

    await rig.wheel(120, { times: 5 })
    await page.waitForTimeout(1500)
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(400)
    // also fails when a viewport leaves its last frame behind
    await expectOn(page, 'viewport-low', [0, 255, 255])
  })
}

for (const backend of ['webgpu', 'webgl'] as const) {
  test(`${backend} backend: shows DOM content when the GPU device is lost, and keeps it`, async ({ rig }) => {
    rig.allowErrors.push('Device Lost') // three reports it
    const { page } = rig
    await page.goto(`/webgpu.html${backend === 'webgl' ? '?webgl' : ''}`)
    await page.waitForFunction(() => (window as any).__webgpu.frames > 0)
    const classes = () => page.evaluate(() => [...document.documentElement.classList])
    expect(await classes()).toContain('js-has-global-canvas')

    await page.evaluate((backend) => {
      const { renderer } = (window as any).__webgpu
      // nothing in a page can take the device away for real: device.destroy() counts as the app's own decision
      if (backend === 'webgpu') return renderer.onDeviceLost({ api: 'WebGPU', message: 'test', reason: 'unknown' })
      const ext = renderer.getContext().getExtension('WEBGL_lose_context')
      ext.loseContext()
      setTimeout(() => ext.restoreContext(), 300)
    }, backend)
    await expect.poll(classes).toContain('js-global-canvas-error')
    expect(await classes()).not.toContain('js-has-global-canvas')

    // three doesn't start again with a new context. Hiding the DOM then would leave the page empty
    await page.waitForTimeout(800)
    expect(await classes()).toContain('js-global-canvas-error')
  })
}
