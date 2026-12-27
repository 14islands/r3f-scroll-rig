// Two scrollbars at once: one for the page and one for a box inside it.
import { test, expect, expectAligned, Rig } from '../helpers'

const positions = (rig: Rig) =>
  rig.eval(() => ({
    page: Math.round(window.scrollY),
    box: Math.round(document.querySelector('#box')?.scrollTop ?? -1),
  }))

/** Which scroller useScrollbar() controls */
const controlled = (rig: Rig) =>
  rig.eval(() => {
    const wrapper = window.__rig.lenis()?.options.wrapper
    return wrapper === window ? 'page' : wrapper?.id
  })

const htmlClasses = (rig: Rig) =>
  rig.eval(() => [...document.documentElement.classList].filter((name) => name.startsWith('js-smooth')))

async function expectScrollToMoves(rig: Rig, target: 'page' | 'box') {
  expect(await controlled(rig)).toBe(target)
  const before = await positions(rig)
  await rig.scrollTo(400, { immediate: true })
  await rig.waitIdle()
  expect(await positions(rig)).toEqual({ ...before, [target]: 400 })
}

test('useScrollbar controls the scrollbar that mounted last', async ({ rig }) => {
  await rig.open('scrollbars')
  await expectScrollToMoves(rig, 'box')
})

test('a canvas that mounts later does not hand control to another scrollbar', async ({ rig }) => {
  await rig.open('scrollbars', { noCanvas: true })
  expect(await controlled(rig)).toBe('box')
  await rig.set({ canvas: true })
  await rig.page.waitForFunction(() => window.__rig.frame > 0, null, { polling: 50 })
  await rig.waitIdle()
  await expectScrollToMoves(rig, 'box')

  // and neither does a canvas that goes away
  await rig.set({ canvas: false })
  await rig.page.waitForFunction(() => !document.querySelector('canvas'), null, { polling: 50 })
  expect(await controlled(rig)).toBe('box')
})

test('children of SmoothScrollbar mount once, also when the canvas comes and goes', async ({ rig }) => {
  await rig.open('scrollbars', { noCanvas: true })
  await rig.set({ canvas: true })
  await rig.page.waitForFunction(() => window.__rig.frame > 0, null, { polling: 50 })
  await rig.set({ canvas: false })
  await rig.page.waitForFunction(() => !document.querySelector('canvas'), null, { polling: 50 })
  for (const name of ['page-content', 'box-content']) {
    expect(await rig.counter(`mount:${name}`), name).toBe(1)
    expect(await rig.counter(`unmount:${name}`), name).toBe(0)
  }
})

test('the canvas takes over the same Lenis instance', async ({ rig }) => {
  await rig.open('scrollbars', { noCanvas: true })
  await rig.eval(() => void ((window as any).firstLenis = window.__rig.lenis()))
  const isSame = () => rig.eval(() => (window as any).firstLenis === window.__rig.lenis())
  await rig.set({ canvas: true })
  await rig.page.waitForFunction(() => window.__rig.frame > 0, null, { polling: 50 })
  await rig.waitIdle()
  expect(await isSame(), 'after the canvas mounted').toBe(true)
  await rig.set({ canvas: false })
  await rig.page.waitForFunction(() => !document.querySelector('canvas'), null, { polling: 50 })
  expect(await isSame(), 'after the canvas unmounted').toBe(true)
})

test('turning both off and on again keeps the order', async ({ rig }) => {
  await rig.open('scrollbars')
  await rig.set({ enabled: false })
  await rig.page.waitForFunction(() => window.__rig.lenis()?.options.smoothWheel === false, null, { polling: 50 })
  expect(await controlled(rig)).toBe('box')
  expect(await htmlClasses(rig)).toEqual(['js-smooth-scrollbar-disabled'])
  await rig.set({ enabled: true })
  await rig.page.waitForFunction(() => window.__rig.lenis()?.options.smoothWheel === true, null, { polling: 50 })
  expect(await htmlClasses(rig)).toEqual(['js-smooth-scrollbar-enabled'])
  await expectScrollToMoves(rig, 'box')
})

test('the page gets control back when the box unmounts', async ({ rig }) => {
  await rig.open('scrollbars', { noBox: true })
  await rig.scrollTo(300, { immediate: true })
  await rig.waitIdle()
  await rig.set({ box: true })
  await rig.page.waitForFunction(() => window.__rig.lenis()?.options.wrapper !== window, null, { polling: 50 })
  await rig.scrollTo(900, { immediate: true })
  await rig.waitIdle()
  expect(await positions(rig)).toEqual({ page: 300, box: 900 })

  await rig.set({ box: false })
  await rig.page.waitForFunction(() => !document.querySelector('#box'), null, { polling: 50 })
  await rig.waitIdle()
  expect(await htmlClasses(rig)).toEqual(['js-smooth-scrollbar-enabled'])
  // the scroll state is the page's again, before it scrolls
  const { y, limit } = await rig.eval(() => ({ ...window.__rig.store.getState().scroll }))
  expect(y).toBe(300)
  expect(limit).toBe(await rig.eval(() => document.documentElement.scrollHeight - window.innerHeight))
  await expectScrollToMoves(rig, 'page')
  expectAligned(await rig.snapshot(), 'after the box')
})

test('a scrollbar with updateGlobalState={false} leaves the global state alone when it unmounts', async ({ rig }) => {
  await rig.open('scrollbars', { boxNoGlobal: true })
  expect(await controlled(rig)).toBe('page')
  await rig.set({ box: false })
  await rig.page.waitForFunction(() => !document.querySelector('#box'), null, { polling: 50 })
  expect(await htmlClasses(rig)).toEqual(['js-smooth-scrollbar-enabled'])
  await rig.scrollTo(400, { immediate: true })
  await rig.waitIdle()
  expect((await positions(rig)).page).toBe(400)
})
