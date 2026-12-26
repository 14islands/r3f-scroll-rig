#!/usr/bin/env node
// Finds what a screenshot can't show: meshes that lag, jump or blink while the page scrolls.
//
//   node check-scroll.mjs http://localhost:3000/ [--desktop] [--from 0] [--to 4000] [--cpu 2] [--wait 4000] [--out dir]
//
// It scrolls the page on an emulated phone (or with a wheel, --desktop) and records every screen the browser shows. Then
// it stops at the same scroll positions, takes a screenshot at rest, and compares. A page that is in sync looks the same
// moving and standing still. Headless Chromium draws WebGL on the CPU, so frames come late like on a slow phone (--cpu
// makes it worse). Needs Playwright in the project, or globally, and its Chromium.
//
// Exit code 0: fine. 1: problems, listed with the worst screens saved as images (moving | at rest). 2: couldn't run.
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const args = process.argv.slice(2)
const flag = (name) => args.includes(`--${name}`)
const option = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback)
const url = args.find((a) => /^https?:/.test(a))
if (!url) {
  console.error('Usage: check-scroll.mjs <url> [--desktop] [--from px] [--to px] [--cpu n] [--wait ms] [--out dir]')
  process.exit(2)
}
const desktop = flag('desktop')
const cpu = Number(option('cpu', 1))
const out = resolve(option('out', 'scroll-check'))

function loadPlaywright() {
  for (const from of [join(process.cwd(), 'noop.js'), import.meta.url])
    for (const name of ['playwright', '@playwright/test', 'playwright-core'])
      try {
        return createRequire(from)(name)
      } catch {}
  console.error(
    'Playwright not found. Install it in the project: npm i -D playwright && npx playwright install chromium'
  )
  process.exit(2)
}
const { chromium, devices } = loadPlaywright()

const browser = await chromium.launch()
const device = desktop
  ? { viewport: { width: 1280, height: 720 } }
  : { ...devices['iPhone 13'], defaultBrowserType: undefined }
const context = await browser.newContext({ ...device, deviceScaleFactor: 1 })
// Some browsers count WebGL on the CPU as too slow, and the rig accepts that: the page would show its HTML fallback and
// pass every check
await context.addInitScript(() => {
  const getContext = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function (type, attributes) {
    return getContext.call(this, type, attributes && { ...attributes, failIfMajorPerformanceCaveat: false })
  }
})
const page = await context.newPage()
const problems = []
const errors = new Set()
page.on('pageerror', (e) => errors.add(e.message.slice(0, 300)))
page.on('console', (m) => m.type() === 'error' && errors.add(m.text().slice(0, 300)))

await page.goto(url, { waitUntil: 'load' })
await page.waitForTimeout(Number(option('wait', 4000)))
const info = await page.evaluate(() => ({
  canvas: !!document.querySelector('#ScrollRig-canvas canvas'),
  failed: document.documentElement.classList.contains('js-global-canvas-error'),
  height: innerHeight,
  end: document.documentElement.scrollHeight - innerHeight,
  tooWide: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  viewport: visualViewport.width,
  layout: innerWidth,
}))
if (!info.canvas || info.failed)
  problems.push('No running GlobalCanvas on the page: only the HTML fallback was checked')
if (info.tooWide > 0 || info.layout > info.viewport + 1)
  problems.push('Something is wider than the screen: a phone can scroll the page sideways')

const from = Number(option('from', 0))
const to = Math.min(Number(option('to', info.end)), info.end)
const rest = async (y) => {
  await page.evaluate((y) => window.scrollTo(0, y), y)
  await page.waitForTimeout(300)
}

// lazy images and textures load on the first visit: that's not what this looks for
for (let y = from; y < to + info.height; y += info.height * 0.7) {
  await page.evaluate((y) => window.scrollTo(0, y), y)
  await page.waitForTimeout(200)
}

// 1. Record. Down through the range, then back up
const cdp = await context.newCDPSession(page)
await rest(from)
await page.waitForTimeout(700)
const moving = []
cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
  moving.push({ data, y: Math.round(metadata.scrollOffsetY) })
  cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
})
await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu })
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 85, everyNthFrame: 1 })
const x = 30 // near the edge, away from things that can be dragged
const swipe = async (direction) => {
  if (desktop) {
    await page.mouse.move(x, info.height / 2)
    for (let i = 0; i < 12; i++) {
      page.mouse.wheel(0, 30 * direction).catch(() => {})
      await page.waitForTimeout(16)
    }
    return page.waitForTimeout(250)
  }
  const touch = (type, y) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }).catch(() => {})
  // a slow drag. A flick on a CPU renderer outruns any overscan, and that says nothing about a phone with a GPU
  const [start, end] = direction > 0 ? [info.height - 90, 90] : [90, info.height - 90]
  await touch('touchStart', start)
  for (let y = start; (end - y) * -direction > 0; y -= 8 * direction) {
    touch('touchMove', y)
    await page.waitForTimeout(16)
  }
  await page.waitForTimeout(80) // let go without momentum
  await touch('touchEnd')
  await page.waitForTimeout(250)
}
const scrollY = () => page.evaluate(() => window.scrollY)
const started = Date.now()
const seconds = (n) => Date.now() - started > n * 1000
while ((await scrollY()) < to - 2 && !seconds(22)) await swipe(1)
const reached = await scrollY()
while ((await scrollY()) > from + 2 && !seconds(32)) await swipe(-1)
await cdp.send('Page.stopScreencast')
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
if (reached < to - 2) console.log(`Checked down to ${Math.round(reached)}px of ${to}px. Use --from for the rest`)

// 2. The same scroll positions at rest. Screens that follow each other are kept together, to see things come and go
const scrolling = moving
  .filter((m, i) => i && m.y !== moving[i - 1].y && m.y >= 0 && m.y <= info.end)
  .map((m, order) => ({ ...m, order }))
const RUN = 6
const every = Math.max(1, Math.ceil(scrolling.length / 84))
const picked = scrolling.filter((m) => Math.floor(m.order / RUN) % every === 0)
const still = {}
for (const y of [...new Set(picked.map((m) => m.y))].sort((a, b) => a - b)) {
  await rest(y)
  still[y] = (await page.screenshot({ type: 'jpeg', quality: 85 })).toString('base64')
}

// 3. Compare in blocks: how far is each part of the picture from where it is at rest?
// Two screenshots at rest tell what a part is supposed to do: travel with the page, or stand still (fixed, sticky). Parts
// that do anything else are animated by the scroll position. They're a frame late as a whole, so they aren't judged.
const lab = await context.newPage()
const results = await lab.evaluate(
  async ({ frames, still }) => {
    const BLOCK = 40
    const REACH = 110
    const TOLERANCE = 8 // px
    const load = async (data) => {
      const image = new Image()
      image.src = 'data:image/jpeg;base64,' + data
      await image.decode()
      const canvas = document.createElement('canvas')
      const scale = Math.min(1, 640 / image.width)
      const w = (canvas.width = Math.round(image.width * scale))
      const h = (canvas.height = Math.round(image.height * scale))
      const c = canvas.getContext('2d', { willReadFrequently: true })
      c.drawImage(image, 0, 0, w, h)
      const d = c.getImageData(0, 0, w, h).data
      const l = new Float32Array(w * h)
      for (let i = 0; i < l.length; i++) l[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11
      return { l, w, h, scale }
    }
    const each = (bx, by, fn) => {
      for (let y = by; y < by + BLOCK; y += 2) for (let x = bx; x < bx + BLOCK; x += 2) fn(x, y)
    }
    const SAMPLES = (BLOCK / 2) ** 2
    // where in `other` is the block of `picture` at bx, by? Straight up or down only
    const find = (picture, other, bx, by) => {
      const { w, h, l } = picture
      const cost = (shift) => {
        let sum = 0
        each(bx, by, (x, y) => (sum += Math.min(60, Math.abs(l[y * w + x] - other.l[(y + shift) * w + x]))))
        return sum / SAMPLES
      }
      const inPlace = cost(0)
      let [shift, best] = [0, inPlace]
      for (let s = Math.max(-REACH, -by); s <= REACH && by + s + BLOCK <= h; s++) {
        const c = cost(s)
        if (c < best - 0.01) [shift, best] = [s, c]
      }
      return { shift, best, inPlace }
    }
    const cache = {}
    const at = async (y) => (cache[y] ??= await load(still[y]))
    const positions = Object.keys(still).map(Number)

    // blocks with a known job at this scroll position
    const jobs = {}
    const judge = async (y) => {
      const other = positions
        .filter((p) => Math.abs(p - y) >= 12 && Math.abs(p - y) <= 80)
        .sort((a, b) => Math.abs(Math.abs(a - y) - 30) - Math.abs(Math.abs(b - y) - 30))[0]
      if (other === undefined) return []
      const [picture, next] = [await at(y), await at(other)]
      const { l, w, h, scale } = picture
      const blocks = []
      for (let by = 0; by + BLOCK <= h; by += BLOCK)
        for (let bx = 0; bx + BLOCK <= w; bx += BLOCK) {
          let edges = 0 // that move when the block moves up or down
          each(bx, by, (x, y) => y + 2 < h && Math.abs(l[y * w + x] - l[(y + 2) * w + x]) > 14 && edges++)
          if (edges < 12) continue
          const { shift, best } = find(picture, next, bx, by)
          const withPage = Math.abs(shift - (y - other) * scale) <= 2
          if (best < 6 && (withPage || Math.abs(shift) <= 1)) blocks.push({ bx, by, withPage })
        }
      return blocks
    }

    const results = []
    for (const { data, y } of frames) {
      const blocks = (jobs[y] ??= await judge(y))
      const picture = await at(y)
      const screen = await load(data)
      const r = { blocks: blocks.length, lag: [], jump: [], gone: 0 }
      for (const { bx, by, withPage } of blocks) {
        const { shift, best, inPlace } = find(picture, screen, bx, by)
        const px = Math.round(shift / picture.scale)
        // found somewhere else, and clearly better than in place
        if (best < 7 && best < inPlace * 0.6 && Math.abs(px) > TOLERANCE) (withPage ? r.lag : r.jump).push(px)
        if (best < 9) continue
        let [mean, spread] = [0, 0]
        each(bx, by, (x, y) => (mean += screen.l[y * screen.w + x] / SAMPLES))
        each(bx, by, (x, y) => (spread += Math.abs(screen.l[y * screen.w + x] - mean) / SAMPLES))
        if (spread < 2.5) r.gone++ // one flat color, where there's something at rest
      }
      results.push(r)
    }
    return results
  },
  { frames: picked.map(({ data, y }) => ({ data, y })), still }
)

// 4. Report
const frames = results.map((r, i) => ({ ...r, i, y: picked[i].y, order: picked[i].order }))
const enough = (n, r) => n >= 3 && n >= r.blocks * 0.05
const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0
const share = (list) => `${list.length} of ${frames.length} screens`
const places = (list) => {
  const spots = [...new Set(list.map((r) => Math.round(r.y / 200) * 200))].sort((a, b) => a - b)
  return `around scroll ${spots.slice(0, 8).join(', ')}${spots.length > 8 ? ', ...' : ''}`
}
const find = (kind, text) => {
  const list = frames.filter((r) => enough(r[kind].length, r))
  // a single screen can be a coincidence: repeating patterns match in several places
  if (list.length <= Math.max(2, frames.length * 0.05)) return []
  const worst = Math.max(...list.map((r) => Math.abs(median(r[kind]))))
  problems.push(`${text} in ${share(list)}, by up to ${worst}px, ${places(list)}`)
  return list.sort((a, b) => b[kind].length * Math.abs(median(b[kind])) - a[kind].length * Math.abs(median(a[kind])))
}
const lagging = find('lag', 'Not on its place on the page')
const jumping = find('jump', 'Should stand still on screen, but moves')
// gone, and there again shortly before and after. Something that fades in was never there before
const near = (r, side) =>
  frames.some((o) => (o.order - r.order) * side > 0 && Math.abs(o.order - r.order) <= 3 && o.gone * 3 < r.gone)
const missing = frames.filter((r) => enough(r.gone, r) && near(r, -1) && near(r, 1)).sort((a, b) => b.gone - a.gone)
if (missing.length) problems.push(`Blinks: gone for a moment in ${share(missing)}, ${places(missing)}`)
errors.forEach((e) => problems.push(`Console error: ${e}`))

const save = async (list, name) => {
  for (const [k, r] of list.slice(0, 3).entries()) {
    const view = await context.newPage()
    const { width, height } = page.viewportSize()
    await view.setViewportSize({ width: width * 2 + 12, height })
    await view.setContent(
      `<body style="margin:0;display:flex;gap:12px;background:#0a8">${[picked[r.i].data, still[r.y]]
        .map((d) => `<img style="width:${width}px;height:${height}px" src="data:image/jpeg;base64,${d}">`)
        .join('')}`
    )
    const file = join(out, `${name}-${k + 1}-at-${r.y}.png`)
    await view.screenshot({ path: file })
    await view.close()
    console.log(`  ${file}`)
  }
}
if (!frames.length) problems.push('The page never scrolled')
console.log(
  `${desktop ? 'Desktop' : 'Phone'}, CPU ${cpu}x slower: ${frames.length} moving screens compared with the page at rest`
)
if (problems.length) {
  console.log(problems.map((p) => `✗ ${p}`).join('\n'))
  mkdirSync(out, { recursive: true })
  writeFileSync(join(out, 'frames.json'), JSON.stringify(frames))
  if (lagging.length || jumping.length || missing.length)
    console.log('Worst screens (left: while scrolling, right: the same position at rest):')
  await save(lagging, 'lag')
  await save(jumping, 'jump')
  await save(missing, 'blink')
} else console.log('✓ Everything stays in place')
await browser.close()
process.exit(problems.length ? 1 : 0)
