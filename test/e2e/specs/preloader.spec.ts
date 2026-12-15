// <PreloadAssets>, usePreloader, useAsset: ready signal, groups, byte progress, R3F cache sharing, GPU warm-up.
// Asset URLs take ?delay=ms and ?kbps=N (see server.mjs), so arrival order is set by the spec.
import { test, expect, Rig, ALIGN_TOLERANCE } from '../helpers'

type Asset = string | { url: string | string[]; group?: 'critical' | 'deferred'; size?: number; type?: string }
type MeshSpec = { id: string; kind: string; url?: string; color: string }

const YELLOW = '#ffff00'
const MAGENTA = '#ff00ff'
const CYAN = '#00ffff'
const RED = '#ff0000'

// solid color assets with sizes no other texture in the suite has, so uploads can be told apart
const png = (hex: string, w: number, h: number, query = '') =>
  `/assets/solid/${hex.slice(1)}-${w}x${h}.png${query && '?' + query}`
const ktx2 = (hex: string, w: number, h: number, query = '') =>
  `/assets/solid/${hex.slice(1)}-${w}x${h}.ktx2${query && '?' + query}`

function open(rig: Rig, { assets = [] as Asset[], meshes = [] as MeshSpec[], ...params } = {} as Record<string, any>) {
  return rig.open('preloader', {
    assets: JSON.stringify(assets),
    meshes: JSON.stringify(meshes),
    ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : v])),
  })
}

const waitEvent = (rig: Rig, type: string, timeout = 15_000) =>
  rig.page.waitForFunction((t) => window.__rig.events(t).length > 0, type, { polling: 20, timeout })

type Timing = { startTime: number; responseEnd: number; encodedBodySize: number }
// Resource Timing for every request whose URL contains `part` (same clock as rig.log: performance.now())
function timings(rig: Rig, part: string): Promise<Timing[]> {
  return rig.eval(
    (p) =>
      (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
        .filter((e) => e.name.includes(p))
        .map(({ startTime, responseEnd, encodedBodySize }) => ({ startTime, responseEnd, encodedBodySize })),
    part
  )
}
async function timing(rig: Rig, part: string) {
  await rig.page.waitForFunction(
    (p) => (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).some((e) => e.name.includes(p)),
    part
  )
  return (await timings(rig, part))[0]
}

type State = { t: number; ready: boolean; progress: number; loaded: number; total: number; errors: any[] }
const states = (rig: Rig) => rig.events('state') as Promise<State[]>

test.describe('ready', () => {
  test('waits for every critical asset, also when they arrive in waves', async ({ rig }) => {
    const first = png(YELLOW, 20, 10, 'delay=100')
    const second = png(CYAN, 22, 10, 'delay=1200')
    await open(rig, { assets: [first, second] })
    await waitEvent(rig, 'ready')
    const [a, b] = [await timing(rig, first), await timing(rig, second)]
    // the gap between the waves is where three's DefaultLoadingManager (drei's useProgress) reports idle
    expect(b.responseEnd - a.responseEnd).toBeGreaterThan(800)
    const [ready] = await rig.events('ready')
    expect(ready.t).toBeGreaterThanOrEqual(b.responseEnd)
    const before = (await states(rig)).filter((s) => s.t < b.responseEnd)
    expect(before.some((s) => s.loaded === 1)).toBe(true)
    expect(before.every((s) => !s.ready && s.progress < 1)).toBe(true)
    // every ready signal fires once
    expect(await rig.events('onReady')).toHaveLength(1)
    await waitEvent(rig, 'ready-promise')
    expect(await rig.events('ready-promise')).toHaveLength(1)
  })

  test('a manifest mounted before ready joins the critical group', async ({ rig }) => {
    const early = png(YELLOW, 20, 12, 'delay=500')
    const late = png(CYAN, 22, 12, 'delay=800')
    await open(rig, { assets: [early], late: [late], lateAt: 100 })
    await waitEvent(rig, 'ready')
    const t = await timing(rig, late)
    const [ready] = await rig.events('ready')
    expect(ready.t).toBeGreaterThanOrEqual(t.responseEnd)
    const last = (await states(rig)).at(-1)!
    expect(last).toMatchObject({ ready: true, loaded: 2, total: 2, progress: 1 })
  })

  test('a 404 is reported in errors and does not block ready', async ({ rig }) => {
    rig.allowErrors.push(/Failed to load resource.*404/)
    const missing = '/assets/missing.png?delay=200'
    const good = png(YELLOW, 20, 14, 'delay=400')
    await open(rig, { assets: [missing, good] })
    await waitEvent(rig, 'ready')
    const state = await rig.value('preloader').then(() => rig.eval(() => window.__rig.values.preloader()))
    expect(state.ready).toBe(true)
    expect(state.progress).toBe(1)
    expect(state.errors).toHaveLength(1)
    expect(state.errors[0].url).toBe(missing)
    expect(state.assets[missing].status).toBe('error')
    expect(state.assets[good].status).toBe('loaded')
  })

  test('progress moves while a scene without its own Suspense boundary holds back the canvas', async ({ rig }) => {
    const fast = png(YELLOW, 20, 17, 'delay=100')
    const slow = png(CYAN, 22, 17, 'delay=1500')
    await open(rig, { assets: [fast, slow], bare: slow })
    await waitEvent(rig, 'ready')
    const s = await timing(rig, slow)
    const early = (await states(rig)).filter((x) => x.t < s.responseEnd)
    expect(early.some((x) => x.loaded === 1 && x.total === 2 && x.progress > 0)).toBe(true)
    // the slow asset was requested once, by the preloader, not again by the suspended hook
    expect(await timings(rig, slow)).toHaveLength(1)
  })

  test('a throwing configure or warm-up step does not block ready', async ({ rig }) => {
    const asset = png(YELLOW, 20, 15)
    await open(rig, { assets: [asset], throwIn: asset })
    await waitEvent(rig, 'ready')
    const state = await rig.eval(() => window.__rig.values.preloader())
    expect(state.assets[asset].status).toBe('loaded')
  })
})

test('deferred assets start after the critical ones and do not block ready', async ({ rig }) => {
  const critical = png(YELLOW, 20, 16, 'delay=600')
  const deferred = png(CYAN, 22, 16, 'delay=1500')
  await open(rig, { assets: [critical, { url: deferred, group: 'deferred' }] })
  await waitEvent(rig, 'ready')
  const c = await timing(rig, critical)
  const d = await timing(rig, deferred)
  expect(d.startTime).toBeGreaterThanOrEqual(c.responseEnd)
  const [ready] = await rig.events('ready')
  expect(ready.t).toBeLessThan(d.responseEnd)
  await rig.page.waitForFunction(() => window.__rig.values.preloader().deferred.loaded === 1)
  const state = await rig.eval(() => window.__rig.values.preloader())
  expect(state.deferred).toEqual({ loaded: 1, total: 1 })
  expect(state.total).toBe(1)
})

test.describe('progress', () => {
  function expectMonotonic(list: State[]) {
    const values = list.map((s) => s.progress)
    for (let i = 1; i < values.length; i++)
      expect(values[i], `progress at ${i}: ${values}`).toBeGreaterThanOrEqual(values[i - 1])
    // 1 exactly once: the state where ready turns true
    const firstOne = values.indexOf(1)
    expect(firstOne).toBeGreaterThan(0)
    expect(list[firstOne].ready).toBe(true)
    expect(list.slice(0, firstOne).every((s) => !s.ready)).toBe(true)
  }

  test('is weighted by declared sizes', async ({ rig }) => {
    const small = '/assets/blob-20000.bin'
    const large = '/assets/blob-180000.bin?delay=800'
    await open(rig, {
      assets: [
        { url: small, size: 20000 },
        { url: large, size: 180000 },
      ],
    })
    await waitEvent(rig, 'ready')
    const list = await states(rig)
    expectMonotonic(list)
    // one of two files done, but 10% of the bytes. Counting files would say 50%.
    const afterSmall = list.find((s) => s.loaded === 1)!
    expect(afterSmall.progress).toBeCloseTo(0.1, 2)
  })

  test('follows the bytes of a slow response and never goes back', async ({ rig }) => {
    const slow = '/assets/blob-200000.bin?kbps=400'
    const quick = '/assets/blob-30000.bin?delay=150'
    const image = png(YELLOW, 20, 18, 'delay=300')
    // no sizes declared: Content-Length comes in with the progress events, the image counts as an average file
    await open(rig, { assets: [slow, quick, image] })
    await waitEvent(rig, 'ready')
    const list = await states(rig)
    expectMonotonic(list)
    const distinct = new Set(list.map((s) => s.progress))
    // counting files gives at most 0, 1/3, 2/3, 1
    expect(distinct.size).toBeGreaterThan(6)
  })
})

test('a mesh waiting for its asset stays hidden while the others render', async ({ rig }) => {
  const slow = png(YELLOW, 24, 20, 'delay=1500')
  await open(rig, {
    assets: [slow],
    meshes: [
      { id: 'plain', kind: 'plain', color: RED },
      { id: 'waiting', kind: 'asset', url: slow, color: YELLOW },
    ],
  })
  await rig.waitIdle()
  expect(await rig.eval(() => window.__rig.values.preloader().ready)).toBe(false)
  const plain = await rig.measure('#plain')
  expect(plain.missing).toBeFalsy()
  expect(plain.err).toBeLessThanOrEqual(ALIGN_TOLERANCE)
  expect((await rig.measure('#waiting')).missing).toBe(true)
  // nothing drawn there: no placeholder, no black or white texture
  const r = await rig.rect('#waiting')
  expect(await rig.pixel(r.left + r.width / 2, r.top + r.height / 2)).toEqual([0, 0, 0, 0])

  await waitEvent(rig, 'ready')
  await rig.waitIdle()
  expect((await rig.measure('#waiting')).err).toBeLessThanOrEqual(ALIGN_TOLERANCE)
  expect((await rig.measure('#plain')).err).toBeLessThanOrEqual(ALIGN_TOLERANCE)
})

test('frameloop="demand" draws a frame when an asset arrives', async ({ rig }) => {
  const slow = png(YELLOW, 26, 20, 'delay=1200')
  await open(rig, { assets: [slow], meshes: [{ id: 'waiting', kind: 'asset', url: slow, color: YELLOW }] })
  await rig.waitIdle()
  const idle = await rig.frameCount()
  await waitEvent(rig, 'draw')
  await rig.waitIdle()
  expect(await rig.frameCount()).toBeGreaterThan(idle)
  expect((await rig.measure('#waiting')).err).toBeLessThanOrEqual(ALIGN_TOLERANCE)
})

for (const hooks of ['now', 'ready']) {
  test(`useLoader and drei hooks reuse the preloaded assets, no second request (hooks mount ${hooks})`, async ({
    rig,
  }) => {
    const requests: string[] = []
    rig.page.on('request', (req) => {
      const url = new URL(req.url())
      if (url.hostname === 'localhost') requests.push(url.pathname + url.search)
    })
    const texture = png(YELLOW, 28, 20, 'delay=300')
    const compressed = ktx2(MAGENTA, 30, 20, 'delay=300')
    const image = png(CYAN, 32, 20)
    const model = '/assets/quad.gltf?delay=300&image=' + encodeURIComponent(image.replace('/assets/', ''))
    await open(rig, {
      hooks,
      assets: [texture, compressed, model],
      meshes: [
        { id: 'useTexture', kind: 'useTexture', url: texture, color: YELLOW },
        { id: 'useLoader', kind: 'useLoader', url: texture, color: YELLOW },
        { id: 'useAsset', kind: 'asset', url: texture, color: YELLOW },
        { id: 'useKTX2', kind: 'useKTX2', url: compressed, color: MAGENTA },
        { id: 'useAssetKTX2', kind: 'asset', url: compressed, color: MAGENTA },
        { id: 'useGLTF', kind: 'useGLTF', url: model, color: CYAN },
        { id: 'useAssetGLTF', kind: 'gltf', url: model, color: CYAN },
      ],
    })
    await waitEvent(rig, 'ready')
    await rig.page.waitForFunction(() => window.__rig.events('draw').length >= 7)
    await rig.waitIdle()
    for (const url of [texture, compressed, model, image]) {
      expect(
        requests.filter((r) => r === url),
        url
      ).toHaveLength(1)
    }
    // the transcoder comes from transcoderPath (never a CDN), once
    expect(requests.filter((r) => r === '/basis/basis_transcoder.js')).toHaveLength(1)
    expect(requests.filter((r) => r === '/basis/basis_transcoder.wasm')).toHaveLength(1)
    // every hook got the same object
    const same = await rig.eval(() => {
      const o = window.__rig.objects
      return {
        texture:
          o.useTexture.material.map === o.useLoader.material.map &&
          o.useLoader.material.map === o.useAsset.material.map,
        ktx2: o.useKTX2.material.map === o.useAssetKTX2.material.map,
      }
    })
    expect(same).toEqual({ texture: true, ktx2: true })
    // glTF shaders are compiled ahead where three has compileAsync (r158+), and skipped on older three
    const hasCompileAsync = await rig.eval(() => typeof window.__rig.three().gl.compileAsync === 'function')
    expect(await rig.events('compileAsync')).toHaveLength(hasCompileAsync ? 1 : 0)
    for (const result of await rig.snapshot()) {
      expect(result.missing, result.id).toBeFalsy()
      expect(result.err, result.id).toBeLessThanOrEqual(ALIGN_TOLERANCE)
    }
  })
}

test.describe('array entries', () => {
  function countRequests(rig: Rig) {
    const requests: string[] = []
    rig.page.on('request', (req) => {
      const url = new URL(req.url())
      if (url.hostname === 'localhost') requests.push(url.pathname + url.search)
    })
    return (url: string) => requests.filter((r) => r === url).length
  }

  for (const hooks of ['now', 'ready']) {
    test(`useTexture([a, b]) reuses an array entry with the same URLs (hooks mount ${hooks})`, async ({ rig }) => {
      const count = countRequests(rig)
      const a = png(YELLOW, 38, 20, 'delay=300')
      const b = png(CYAN, 40, 20, 'delay=500')
      await open(rig, {
        hooks,
        assets: [{ url: [a, b] }],
        meshes: [
          { id: 'useTextureArray', kind: 'useTextureArray', url: [a, b], color: YELLOW },
          { id: 'assetArray', kind: 'assetArray', url: [a, b], color: YELLOW },
        ],
      })
      await waitEvent(rig, 'ready')
      await rig.page.waitForFunction(() => window.__rig.events('draw').length >= 2)
      await rig.waitIdle()
      expect(count(a), a).toBe(1)
      expect(count(b), b).toBe(1)
      expect(
        await rig.eval(() => {
          const o = window.__rig.objects
          return o.useTextureArray.material.map === o.assetArray.material.map
        })
      ).toBe(true)
      // an array entry without sizes counts as two files: progress went through 0.5 when the first arrived
      const state = await rig.eval(() => window.__rig.values.preloader())
      expect(state).toMatchObject({ ready: true, loaded: 1, total: 1, errors: [] })
      for (const result of await rig.snapshot()) expect(result.err, result.id).toBeLessThanOrEqual(ALIGN_TOLERANCE)
    })
  }

  test('single entries do not cover useTexture([a, b]): it creates and uploads its own textures (documented)', async ({
    rig,
  }) => {
    const count = countRequests(rig)
    const a = png(YELLOW, 42, 20)
    const b = png(CYAN, 44, 20)
    await open(rig, {
      hooks: 'ready',
      assets: [a, b],
      meshes: [{ id: 'useTextureArray', kind: 'useTextureArray', url: [a, b], color: YELLOW }],
    })
    await waitEvent(rig, 'draw')
    await rig.waitIdle()
    // Chrome serves the second image load from its memory cache, so the network sees one request...
    expect(count(a)).toBe(1)
    expect(count(b)).toBe(1)
    // ...but the array hook has its own cache entry: a second Texture, decoded and uploaded again
    const separate = await rig.eval(
      (url) => window.__rig.objects.useTextureArray.material.map !== window.__rig.values.asset(url),
      a
    )
    expect(separate).toBe(true)
    const uploads = (await rig.events('upload')).filter((u) => u.fn === 'texStorage2D' || u.fn === 'texImage2D')
    expect(uploads.filter((u) => u.w === 42 && u.h === 20)).toHaveLength(2)
  })
})

test.describe('recordAssets', () => {
  function watch(rig: Rig) {
    const requests: string[] = []
    const warnings: string[] = []
    rig.page.on('request', (req) => {
      const url = new URL(req.url())
      if (url.hostname === 'localhost') requests.push(url.pathname + url.search)
    })
    rig.page.on('console', (m) => {
      if (m.type() === 'warning') warnings.push(m.text())
    })
    return { requests, warnings }
  }
  const report = (rig: Rig) => rig.eval(() => window.__rig.values.report())

  const texture = png(YELLOW, 46, 20)
  const compressed = ktx2(MAGENTA, 48, 20)
  const image = png(CYAN, 50, 20)
  const model = '/assets/quad.gltf?image=' + encodeURIComponent(image.replace('/assets/', ''))
  const meshes = [
    { id: 'useTexture', kind: 'useTexture', url: texture, color: YELLOW },
    { id: 'useLoader', kind: 'useLoader', url: texture, color: YELLOW },
    { id: 'useKTX2', kind: 'useKTX2', url: compressed, color: MAGENTA },
    { id: 'useGLTF', kind: 'useGLTF', url: model, color: CYAN },
  ]

  test('lists what declarative hooks load, and its manifest preloads all of it', async ({ rig }) => {
    const { requests, warnings } = watch(rig)
    // prototype: hooks only, no manifest
    await open(rig, { record: true, meshes })
    await rig.page.waitForFunction(() => window.__rig.events('draw').length >= 4)
    await rig.waitIdle()
    const first = await report(rig)
    // the glTF's own image and the basis transcoder are not app assets
    expect(first.loads.map((l: any) => l.url).sort()).toEqual([compressed, model, texture].sort())
    expect(first.unlisted).toHaveLength(3)
    expect(first.manifest.every((e: any) => e.group === 'critical' && e.size > 0)).toBe(true)
    await rig.page.waitForTimeout(1200) // the warning is debounced
    const warning = warnings.find((w) => w.includes('not in <PreloadAssets>'))!
    expect(warning).toBeTruthy()
    for (const url of [texture, compressed, model]) expect(warning).toContain(url)

    // final build: the suggested manifest, unchanged
    const before = requests.length
    await open(rig, { record: true, meshes, assets: first.manifest })
    await waitEvent(rig, 'ready')
    await rig.page.waitForFunction(() => window.__rig.events('draw').length >= 4)
    await rig.waitIdle()
    const second = await report(rig)
    expect(second.unlisted).toEqual([])
    expect(second.unused).toEqual([])
    expect(second.loads.every((l: any) => l.listed)).toBe(true)
    const after = requests.slice(before)
    for (const url of [texture, compressed, model, image])
      expect(
        after.filter((r) => r === url),
        url
      ).toHaveLength(1)
    // declared sizes match what the recorder measured: progress is exact
    const state = await rig.eval(() => window.__rig.values.preloader())
    for (const entry of first.manifest) expect(state.assets[entry.url].bytesTotal).toBe(entry.size)
  })

  test('flags assets loaded after ready as deferred, and listed assets nothing renders as unused', async ({ rig }) => {
    const listed = png(YELLOW, 52, 20)
    const unused = png(CYAN, 54, 20)
    const late = png(MAGENTA, 56, 20)
    const inUniform = png(YELLOW, 58, 20) // used, through an array uniform
    await open(rig, {
      record: true,
      hooks: 'ready',
      assets: [listed, unused, inUniform],
      meshes: [
        { id: 'listed', kind: 'useTexture', url: listed, color: YELLOW },
        { id: 'late', kind: 'useTexture', url: late, color: MAGENTA },
        { id: 'inUniform', kind: 'uniformArray', url: inUniform, color: YELLOW },
      ],
    })
    await rig.page.waitForFunction(() => window.__rig.events('draw').length >= 3)
    await rig.waitIdle()
    const result = await report(rig)
    expect(result.unlisted.map((l: any) => [l.url, l.afterReady])).toEqual([[late, true]])
    expect(result.unused).toEqual([unused])
    expect(result.manifest.find((e: any) => e.url === late).group).toBe('deferred')
    expect(result.manifest.find((e: any) => e.url === listed).group).toBe('critical')
  })
})

test('deferred="manual" holds the deferred group until loadDeferred()', async ({ rig }) => {
  const critical = png(YELLOW, 20, 19, 'delay=200')
  const deferred = png(CYAN, 22, 19)
  await open(rig, { deferredManual: true, assets: [critical, { url: deferred, group: 'deferred' }] })
  await waitEvent(rig, 'ready')
  await rig.page.waitForTimeout(800)
  expect(await timings(rig, deferred), 'requested before loadDeferred()').toHaveLength(0)
  const before = await rig.eval(() => performance.now())
  await rig.eval(() => window.__rig.values.loadDeferred())
  await rig.page.waitForFunction(() => window.__rig.values.preloader().deferred.loaded === 1)
  expect((await timing(rig, deferred)).startTime).toBeGreaterThanOrEqual(before)
})

test.describe('GPU warm-up', () => {
  const sizes = { png: [34, 20], ktx2: [36, 20] }
  const assets = [png(YELLOW, 34, 20, 'delay=300'), ktx2(MAGENTA, 36, 20, 'delay=300')]
  const meshes = [
    { id: 'png', kind: 'asset', url: assets[0], color: YELLOW },
    { id: 'ktx2', kind: 'asset', url: assets[1], color: MAGENTA },
  ]

  async function uploads(rig: Rig) {
    await rig.page.waitForFunction(() => window.__rig.events('draw').length >= 2)
    await rig.waitIdle()
    const draws = await rig.events('draw')
    const all = await rig.events('upload')
    return Object.entries(sizes).map(([id, [w, h]]) => ({
      id,
      upload: all.find((u) => u.w === w && u.h === h),
      draw: draws.find((d) => d.id === id),
    }))
  }

  test('textures are uploaded before the first frame that shows them', async ({ rig }) => {
    await open(rig, { assets, meshes })
    for (const { id, upload, draw } of await uploads(rig)) {
      expect(upload, id).toBeTruthy()
      expect(upload.inFrame, `${id} uploaded inside a frame`).toBe(false)
      expect(upload.frame, id).toBeLessThan(draw.frame)
    }
    for (const result of await rig.snapshot()) expect(result.err, result.id).toBeLessThanOrEqual(ALIGN_TOLERANCE)
  })

  test('after ready, uploads are spread over animation frames', async ({ rig }) => {
    const sizes = [60, 62, 64, 66, 68]
    // the critical asset arrives late, so the deferred ones start (and arrive together) after ready
    await open(rig, {
      assets: [png(YELLOW, 20, 21, 'delay=300'), ...sizes.map((w) => ({ url: png(CYAN, w, 20), group: 'deferred' }))],
    })
    await rig.page.waitForFunction(() => window.__rig.values.preloader().deferred.loaded === 5)
    const ready = (await rig.events('ready'))[0].t
    const uploads = (await rig.events('upload'))
      .filter((u) => u.fn === 'texStorage2D' && sizes.includes(u.w) && u.h === 20)
      .map((u) => u.t)
      .sort((a, b) => a - b)
    expect(uploads).toHaveLength(5)
    expect(uploads[0]).toBeGreaterThanOrEqual(ready)
    // one per animation frame: never two in the same frame
    for (let i = 1; i < uploads.length; i++) expect(uploads[i] - uploads[i - 1], `gap ${i}`).toBeGreaterThan(8)
  })

  test('configure gets the renderer and runs before the only upload', async ({ rig }) => {
    const url = png(YELLOW, 70, 20, 'delay=200')
    await open(rig, {
      assets: [url],
      configureAniso: url,
      meshes: [{ id: 'aniso', kind: 'asset', url, color: YELLOW }],
    })
    await waitEvent(rig, 'draw')
    await rig.waitIdle()
    const [configured] = await rig.events('configure')
    expect(configured.hasRenderer).toBe(true)
    expect(configured.anisotropy).toBeGreaterThanOrEqual(1)
    const uploads = (await rig.events('upload')).filter((u) => u.fn === 'texStorage2D' && u.w === 70 && u.h === 20)
    expect(uploads).toHaveLength(1)
    expect(uploads[0].t).toBeGreaterThan(configured.t)
  })

  for (const compiled of [true, false]) {
    test(`compileScene() compiles hidden meshes ahead of the frame that shows them (${compiled ? 'compiled' : 'control'})`, async ({
      rig,
    }) => {
      await open(rig, { assets: [png(YELLOW, 20, 23)], meshes: [{ id: 'hidden', kind: 'hidden', color: MAGENTA }] })
      await waitEvent(rig, 'ready')
      await rig.waitIdle()
      if (compiled) await rig.eval(() => window.__rig.values.compileScene())
      const before = (await rig.events('link')).length
      await rig.set({ showHidden: true })
      await rig.waitIdle()
      expect((await rig.measure('#hidden')).missing, 'shown').toBeFalsy()
      const linkedInFrame = (await rig.events('link')).slice(before).filter((l) => l.inFrame)
      expect(linkedInFrame.length).toBe(compiled ? 0 : 1)
    })
  }

  test('without warmup the upload happens in the first frame that draws (control)', async ({ rig }) => {
    await open(rig, { assets, meshes, warmup: 0 })
    for (const { id, upload, draw } of await uploads(rig)) {
      expect(upload.inFrame, id).toBe(true)
      expect(upload.frame, id).toBe(draw.frame)
    }
  })
})
