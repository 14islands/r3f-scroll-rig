// The `/scrollbar` entry: smooth scrolling and DOM tracking for pages without a canvas.
import { test, expect } from '../helpers'

test('smooth scrolls and tracks elements without three.js', async ({ rig }) => {
  await rig.open('', {}, { path: '/scrollbar-only.html' })
  expect(await rig.eval(() => !!document.querySelector('canvas'))).toBe(false)
  expect(await rig.value('scrollbar')).toEqual({ enabled: true })

  // Lenis runs its own requestAnimationFrame loop here
  await rig.wheel(400, { times: 2 })
  await rig.page.waitForFunction(() => !window.__rig.isScrolling() && window.scrollY === 800, null, {
    polling: 50,
    timeout: 5000,
  })
  expect(await rig.counter('onScroll')).toBeGreaterThan(5)

  // the tracker follows the DOM: #target sits at document y 1500
  const tracker = await rig.eval(() => {
    const t = window.__rig.values.tracker
    return { top: t.rect.top, height: t.rect.height, position: { ...t.position }, inViewport: t.inViewport }
  })
  expect(tracker.top).toBe(1500)
  expect(tracker.height).toBe(300)
  const dom = await rig.rect('#target')
  expect(dom.top).toBe(700)
  expect(tracker.inViewport).toBe(true)

  await rig.eval(() => window.__rig.values.scrollTo(0, { immediate: true }))
  await rig.page.waitForFunction(() => window.scrollY === 0, null, { polling: 50, timeout: 5000 })

  // scrollTo forwards Lenis options: selector target with an offset, no animation
  await rig.eval(() => window.__rig.values.scrollToTarget())
  await rig.page.waitForFunction(() => window.scrollY === 1400, null, { polling: 50, timeout: 5000 })
})

test('the scrollbar bundle does not pull in three.js or R3F', async ({ rig }) => {
  const meta = await (await rig.page.request.get('/__meta')).json()
  const outputs = Object.entries<any>(meta.outputs).filter(([file]) => file.endsWith('.js'))
  const inputsOf = (name: string) => Object.keys(outputs.find(([file]) => file.endsWith(name))![1].inputs)
  const scrollbar = inputsOf('scrollbar-only.js')
  expect(scrollbar.some((i) => i.includes('lenis'))).toBe(true)
  expect(scrollbar.filter((i) => /node_modules\/(three|@react-three)\//.test(i))).toEqual([])
  // sanity check: the full app bundle does
  expect(inputsOf('app.js').some((i) => /node_modules\/three\//.test(i))).toBe(true)
})
