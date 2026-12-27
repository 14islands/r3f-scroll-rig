// GlobalCanvas setup, debug flag, CSS helper classes, WebGL failure fallback and render function children.
import { test, expect, expectAligned, Rig } from '../helpers'

const style = (rig: Rig, selector: string) =>
  rig.eval((s) => {
    const cs = getComputedStyle(document.querySelector(s)!)
    return { visibility: cs.visibility, color: cs.color }
  }, selector)

const HIDDEN = { visibility: 'hidden', color: 'rgb(0, 0, 255)' }
const TRANSPARENT = { visibility: 'visible', color: 'rgba(0, 0, 0, 0)' }
const SHOWN = { visibility: 'visible', color: 'rgb(0, 0, 255)' }

test('mounts a fixed full-viewport canvas and flags the document', async ({ rig }) => {
  await rig.open('canvas')
  const canvas = await rig.eval(() => {
    const wrapper = document.getElementById('ScrollRig-canvas')!
    const cs = getComputedStyle(wrapper)
    const c = wrapper.querySelector('canvas')!
    return { position: cs.position, top: cs.top, width: c.width, height: c.height }
  })
  expect(canvas).toEqual({ position: 'fixed', top: '0px', width: 1280, height: 720 })
  expect(await rig.eval(() => document.documentElement.classList.contains('js-has-global-canvas'))).toBe(true)
  expect(await rig.eval(() => window.__rig.store.getState().isCanvasAvailable)).toBe(true)
  const { rig: version } = await (await rig.page.request.get('/__versions')).json()
  expect(await rig.eval(() => (window as any).__r3f_scroll_rig)).toBe(version)
})

test('?debug turns on debug mode and logs the version', async ({ rig }) => {
  const info: string[] = []
  rig.page.on('console', (m) => m.type() === 'info' && info.push(m.text()))
  await rig.open('canvas', { debug: true })
  expect(await rig.eval(() => window.__rig.store.getState().debug)).toBe(true)
  expect(info.some((m) => /^@14islands\/r3f-scroll-rig@\d/.test(m))).toBe(true)
})

test('CSS helpers hide DOM content the canvas replaces', async ({ rig }) => {
  await rig.open('canvas')
  expect(await style(rig, '#hidden')).toEqual(HIDDEN)
  expect(await style(rig, '#hiddenWhenSmooth')).toEqual(HIDDEN)
  expect(await style(rig, '#transparentColor')).toEqual(TRANSPARENT)
  expect(await style(rig, '#transparentColorWhenSmooth')).toEqual(TRANSPARENT)
})

test('*WhenSmooth helpers show content again when the smooth scrollbar is disabled', async ({ rig }) => {
  await rig.open('canvas', { native: true })
  expect(await style(rig, '#hidden')).toEqual(HIDDEN)
  expect(await style(rig, '#hiddenWhenSmooth')).toEqual(SHOWN)
  expect(await style(rig, '#transparentColor')).toEqual(TRANSPARENT)
  expect(await style(rig, '#transparentColorWhenSmooth')).toEqual(SHOWN)
})

test('falls back to DOM content and native scrolling when WebGL is unavailable', async ({ rig }) => {
  // three.js and React report the failed context creation on the console
  rig.allowErrors = [/WebGL/i]
  await rig.page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    // @ts-ignore
    HTMLCanvasElement.prototype.getContext = function (type: string, ...args: any[]) {
      if (/webgl/.test(type)) return null
      return getContext.call(this, type as any, ...args)
    }
  })
  await rig.open('canvas')
  expect((await rig.events('canvas-error')).length).toBeGreaterThan(0)
  const classes = await rig.eval(() => [...document.documentElement.classList])
  expect(classes).toContain('js-global-canvas-error')
  expect(classes).not.toContain('js-has-global-canvas')
  expect(await rig.eval(() => window.__rig.store.getState().isCanvasAvailable)).toBe(false)
  // everything the canvas would have drawn is visible in the DOM again
  for (const id of ['#hidden', '#hiddenWhenSmooth', '#transparentColor', '#transparentColorWhenSmooth']) {
    expect(await style(rig, id), id).toEqual(SHOWN)
  }
  // the scrollbar switched to its own animation frame loop and still smooth scrolls
  await rig.page.waitForFunction(() => !!window.__rig.lenis(), null, { polling: 50, timeout: 5000 })
  await rig.wheel(300)
  await rig.page.waitForFunction(() => window.scrollY === 300 && !window.__rig.isScrolling(), null, {
    polling: 50,
    timeout: 5000,
  })
  expect(await rig.counter('onScroll')).toBeGreaterThan(5)
})

// What a phone does to a page in the background
const loseContext = (rig: Rig) =>
  rig.eval(() => {
    const gl = document.querySelector<HTMLCanvasElement>('#ScrollRig-canvas canvas')!.getContext('webgl2')!
    const ext = gl.getExtension('WEBGL_lose_context')!
    ;(window as any).restoreContext = () => ext.restoreContext()
    ext.loseContext()
  })
const restoreContext = (rig: Rig) => rig.eval(() => (window as any).restoreContext())

const available = (rig: Rig) => rig.eval(() => window.__rig.store.getState().isCanvasAvailable)
const documentClasses = (rig: Rig) => rig.eval(() => [...document.documentElement.classList])

test('shows DOM content while the WebGL context is lost, and draws again when it is back', async ({ rig }) => {
  await rig.open('canvas', { fn: true })
  await rig.waitIdle()
  expectAligned(await rig.snapshot())
  await rig.eval(() => void ((window as any).firstLenis = window.__rig.lenis()))
  const sameLenis = () => rig.eval(() => (window as any).firstLenis === window.__rig.lenis())

  await loseContext(rig)
  await expect.poll(() => available(rig)).toBe(false)
  expect(await documentClasses(rig)).toContain('js-global-canvas-error')
  expect(await documentClasses(rig)).not.toContain('js-has-global-canvas')
  for (const id of ['#hidden', '#hiddenWhenSmooth', '#transparentColor', '#transparentColorWhenSmooth']) {
    expect(await style(rig, id), id).toEqual(SHOWN)
  }

  // smooth scroll goes on, with the same Lenis
  await rig.wheel(300)
  await expect.poll(() => rig.eval(() => window.scrollY)).toBe(300)
  expect(await rig.counter('onScroll')).toBeGreaterThan(5)
  await rig.scrollTo(0, { immediate: true })
  await rig.waitIdle()
  expect(await sameLenis()).toBe(true)

  await restoreContext(rig)
  await expect.poll(() => available(rig)).toBe(true)
  expect(await documentClasses(rig)).toContain('js-has-global-canvas')
  expect(await documentClasses(rig)).not.toContain('js-global-canvas-error')
  expect(await style(rig, '#hidden')).toEqual(HIDDEN)
  expect(await style(rig, '#transparentColor')).toEqual(TRANSPARENT)
  // drawn without a scroll or any other reason for a frame
  await rig.waitIdle()
  expectAligned(await rig.snapshot())

  expect(await sameLenis()).toBe(true)
  expect(await rig.counter('mount:extra')).toBe(1)
  expect(await rig.counter('unmount:extra')).toBe(0)
})

test('the context R3F drops when a canvas unmounts does not count as lost', async ({ rig }) => {
  await rig.open('basic')
  await rig.eval(() => {
    const canvas = document.querySelector('#ScrollRig-canvas canvas')!
    canvas.addEventListener('webglcontextlost', () => window.__rig.count('dropped'))
  })
  await rig.set({ canvas: false })
  await rig.set({ canvas: true })
  // half a second later, when the next canvas is in use
  await expect.poll(() => rig.counter('dropped')).toBe(1)
  expect(await available(rig)).toBe(true)
  expect(await documentClasses(rig)).toContain('js-has-global-canvas')
  expect(await documentClasses(rig)).not.toContain('js-global-canvas-error')

  // a canvas that unmounts without a context leaves nothing behind. Wait until R3F has its renderer: loseContext() would
  // make the context itself, and R3F would start with a lost one
  await rig.waitIdle()
  await loseContext(rig)
  await expect.poll(() => available(rig)).toBe(false)
  await rig.set({ canvas: false })
  await expect.poll(() => documentClasses(rig)).not.toContain('js-global-canvas-error')
  await rig.set({ canvas: true })
  await expect.poll(() => available(rig)).toBe(true)
  await rig.waitIdle()
  expectAligned(await rig.snapshot())
})

test('an app that turned WebGL off itself keeps it off when the context comes back', async ({ rig }) => {
  await rig.open('canvas')
  await rig.eval(() => window.__rig.store.setState({ isCanvasAvailable: false }))
  await loseContext(rig)
  await rig.waitIdle()
  await restoreContext(rig)
  await rig.waitIdle()
  expect(await available(rig)).toBe(false)
})

test('render function children wrap the global children', async ({ rig }) => {
  await rig.open('canvas', { fn: true })
  expect(await rig.counter('mount:extra')).toBe(1)
  const ancestors = await rig.eval(() => {
    const names: string[] = []
    for (let o = window.__rig.objects.box; o; o = o.parent) names.push(o.name || o.type)
    return names
  })
  expect(ancestors).toContain('wrapper')
  expect(ancestors.at(-1)).toBe('Scene')
  await rig.waitIdle()
  expectAligned(await rig.snapshot())
})
