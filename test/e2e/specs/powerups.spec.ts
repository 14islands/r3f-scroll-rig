// Powerups (ParallaxScrollScene, StickyScrollScene, WebGLImage, WebGLText) and useImageAsTexture.
import { test, expect, expectAligned, Rig } from '../helpers'

test('ParallaxScrollScene offsets the mesh by speed and scroll progress', async ({ rig }) => {
  const speed = 1.5
  await rig.open('powerups', { which: 'parallax', speed })
  const docTop = 1200
  const vh = 720
  // element top at these viewport positions: progress 0.39 .. 0.61, the mesh stays on screen
  for (const top of [360, 260, 160]) {
    await rig.scrollTo(docTop - top, { immediate: true })
    await rig.waitIdle()
    const m = await rig.measure('#parallax', '#ff0000')
    expect(m.missing, `drawn at ${top}`).toBeFalsy()
    const progress = (vh - top) / (vh + 200)
    const offset = (speed - 1) * (progress * 2 - 1) * vh // scene units = px, y up
    expect(m.gl!.top!, `top at ${top}`).toBeCloseTo(top - offset, 0)
    expect(m.gl!.bottom! - m.gl!.top!).toBeCloseTo(200, 0)
  }
})

test('StickyScrollScene follows a position:sticky element on every frame', async ({ rig }) => {
  await rig.open('powerups', { which: 'sticky' })
  await rig.waitIdle()
  // scroll through: before sticky, stuck, released
  const frames = await rig.record(() => rig.scrollTo(2600, { duration: 3 }), { align: true })
  expect(frames.length).toBeGreaterThan(30)
  expectAligned(frames)
  for (const y of [300, 1200, 2300]) {
    await rig.scrollTo(y, { immediate: true })
    await rig.waitIdle()
    expectAligned(await rig.snapshot(), `at ${y}`)
  }
})

// With globalRender={false} the app renders at priority 1. ScrollScene then moves its content at priority 0 but
// passed priority 1 to its children: StickyScrollScene placed the mesh after the app had rendered, one frame late
test('StickyScrollScene is in sync with an app render loop when globalRender is false', async ({ rig }) => {
  await rig.open('powerups', { which: 'sticky', render: 'custom' })
  await rig.waitIdle()
  const frames = await rig.record(() => rig.scrollTo(2600, { duration: 3 }), { align: true })
  expect(frames.length).toBeGreaterThan(30)
  expect(await rig.counter('custom-render')).toBeGreaterThan(30)
  expectAligned(frames)
})

async function waitForPixel(rig: Rig, x: number, y: number) {
  await rig.page.waitForFunction(
    ([x, y]) => {
      window.__rig.nextFrame()
      return window.__rig.pixel(x, y)?.[3] === 255
    },
    [x, y],
    { polling: 100, timeout: 10_000 }
  )
}

test('WebGLImage renders the DOM image texture upright', async ({ rig }) => {
  await rig.open('powerups', { which: 'image' })
  // img: 100,100 256x256, top half red, bottom half blue
  await waitForPixel(rig, 228, 164)
  expect(await rig.pixel(228, 164), 'top').toEqual([255, 0, 0, 255])
  expect(await rig.pixel(228, 292), 'bottom').toEqual([0, 0, 255, 255])
  expect(await rig.pixel(90, 228), 'outside').toEqual([0, 0, 0, 0])
  // each half covers its part of the image element. The 64px texture is stretched 4x,
  // so linear filtering blurs the seam over a few pixels.
  const area = { left: 60, top: 60, width: 340, height: 340 }
  const red = await rig.eval(([r]) => window.__rig.ink(r, '#ff0000'), [area] as const)
  const blue = await rig.eval(([r]) => window.__rig.ink(r, '#0000ff'), [area] as const)
  expect(red!.box).toMatchObject({ left: 100, right: 356, top: 100 })
  expect(blue!.box).toMatchObject({ left: 100, right: 356, bottom: 356 })
  expect(Math.abs(red!.box!.bottom - 228)).toBeLessThanOrEqual(3)
  expect(Math.abs(blue!.box!.top - 228)).toBeLessThanOrEqual(3)
})

test('useImageAsTexture loads the srcset candidate the browser picked', async ({ rig }) => {
  await rig.open('powerups', { which: 'srcset' })
  await waitForPixel(rig, 260, 180)
  // dpr 1: small.png (32x16, green), not large.png (64x32, magenta)
  expect(await rig.value('texture')).toMatchObject({ width: 32, height: 16 })
  expect((await rig.value('texture')).src).toMatch(/small\.png$/)
  expect(await rig.pixel(260, 180)).toEqual([0, 255, 0, 255])
})

test('useImageAsTexture accepts webp from the first request, and loading the rig decodes no test image', async ({
  rig,
}) => {
  await rig.page.addInitScript(() => {
    const srcs: string[] = ((window as any).__imgSrcs = [])
    const desc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src')!
    Object.defineProperty(HTMLImageElement.prototype, 'src', {
      ...desc,
      set(value: string) {
        srcs.push(String(value).slice(0, 20))
        desc.set!.call(this, value)
      },
    })
  })
  const accept: string[] = []
  rig.page.on('request', (req) => {
    if (/small\.png/.test(req.url()) && req.resourceType() === 'fetch') accept.push(req.headers()['accept'])
  })
  await rig.open('powerups', { which: 'srcset' })
  await waitForPixel(rig, 260, 180)
  // the texture fetch (ImageBitmapLoader) asks for webp like the <img> did
  expect(accept).toEqual(['image/webp,*/*'])
  // no webp detection image created when the module loads
  const srcs: string[] = await rig.eval(() => (window as any).__imgSrcs)
  expect(srcs.filter((s) => s.startsWith('data:image/webp'))).toEqual([])
})

test('useImageAsTexture works for two images with the same props', async ({ rig }) => {
  await rig.open('powerups', { which: 'twins' })
  // top half red, bottom half blue. The fixture fails the test if the canvas throws
  for (const x of [200, 500]) {
    await waitForPixel(rig, x, 150)
    expect(await rig.pixel(x, 150), `top at ${x}`).toEqual([255, 0, 0, 255])
    expect(await rig.pixel(x, 250), `bottom at ${x}`).toEqual([0, 0, 255, 255])
  }
})

test('WebGLText renders the text inside the DOM text box', async ({ rig }) => {
  await rig.open('powerups', { which: 'text' })
  await rig.eval(() => document.fonts.load('48px testfont'))
  await rig.page.waitForFunction(() => window.__rig.events('text-sync').length > 0, null, {
    polling: 100,
    timeout: 15_000,
  })
  await rig.nextFrame()
  // DOM text is transparent (styles.transparentColor): the canvas takes the parent's color
  expect(await rig.eval(() => getComputedStyle(document.querySelector('#text')!).color)).toBe('rgba(0, 0, 0, 0)')
  const line = await rig.eval(() => {
    const range = document.createRange()
    range.selectNodeContents(document.querySelector('#text')!)
    const r = range.getBoundingClientRect()
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }
  })
  const ink = await rig.eval(([rect]) => window.__rig.ink(rect, '#ff0000'), [
    { left: line.left - 40, top: line.top - 40, width: line.width + 80, height: line.height + 80 },
  ] as const)
  expect(ink!.count, 'text pixels').toBeGreaterThan(500)
  // glyph ink sits inside the line box, give or take side bearings
  expect(ink!.box!.left).toBeGreaterThan(line.left - 4)
  expect(ink!.box!.right).toBeLessThan(line.right + 4)
  expect(ink!.box!.top).toBeGreaterThan(line.top - 4)
  expect(ink!.box!.bottom).toBeLessThan(line.bottom + 4)
  // and spans most of it
  expect(ink!.box!.right - ink!.box!.left).toBeGreaterThan(line.width * 0.9)
})
