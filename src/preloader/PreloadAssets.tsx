import { useMemo, useRef } from 'react'
import { useThree, useLoader, invalidate } from '@react-three/fiber'
import { TextureLoader, FileLoader } from 'three'
import type { Texture, WebGLRenderer, Camera, Scene, Loader } from 'three'

import { useLayoutEffect } from '../hooks/useIsomorphicLayoutEffect'
import { requestRender } from '../renderer-api'
import {
  usePreloader,
  updateAssets,
  criticalPending,
  markReady,
  assetKey,
  AssetType,
  AssetGroup,
  AssetState,
} from './store'

type LoaderClass = new (...args: any[]) => Loader | { load: (...args: any[]) => any }
type Extensions = (loader: any) => void

export type AssetEntry = {
  /**
   * One URL, or several loaded as one entry for hooks that take an array: `useTexture([a, b])` is cached under
   * `[TextureLoader, a, b]`, so it only reuses an entry with the same URLs in the same order
   */
  url: string | string[]
  /** inferred from the extension: .ktx2, .glb/.gltf, images are textures, anything else is a file */
  type?: AssetType
  /** critical assets gate `ready`. Deferred ones start loading after that. Default: critical */
  group?: AssetGroup
  /** size in bytes. Makes progress exact from the start, and is the only size source for images */
  size?: number
  /** loader class for this asset. Must be the class the reading hook uses, or the asset is loaded twice */
  loader?: LoaderClass
  /** runs on the loader before the request, like useLoader's third argument */
  extensions?: Extensions
  /** called with the loaded asset before it is uploaded to the GPU, for instance to set colorSpace or flipY */
  configure?: (asset: any) => void
}

export type PreloadAssetsProps = {
  assets: (string | AssetEntry)[]
  /**
   * Loader classes per type. `ktx2` and `gltf` have no default: pass the class your hooks use,
   * e.g. `KTX2Loader` and `GLTFLoader` from three-stdlib for drei's useKTX2 / useGLTF.
   */
  loaders?: Partial<Record<AssetType, LoaderClass>>
  /** loader extensions per type, applied before the per-asset `extensions` */
  extensions?: Partial<Record<AssetType, Extensions>>
  /** folder with basis_transcoder.js and .wasm, self-hosted from three/examples/jsm/libs/basis. Required for ktx2 */
  transcoderPath?: string
  /** upload textures to the GPU as they arrive (gl.initTexture), and compile glTF scenes where three supports compileAsync */
  warmup?: boolean
  onReady?: () => void
}

const DEFAULT_LOADERS: Partial<Record<AssetType, LoaderClass>> = { texture: TextureLoader, file: FileLoader }

export function inferType(url: string): AssetType {
  const ext = url.split(/[?#]/)[0].split('.').pop()!.toLowerCase()
  if (ext === 'ktx2') return 'ktx2'
  if (ext === 'glb' || ext === 'gltf') return 'gltf'
  if (['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif'].includes(ext)) return 'texture'
  return 'file'
}

type Job = {
  entry: AssetEntry & { type: AssetType; group: AssetGroup }
  key: string
  Proto?: LoaderClass
  extensions: Extensions
  warmup: boolean
  started: boolean
  request?: Promise<any>
}

// Loads outlive the component, like R3F's cache: one job per URL (or array of URLs)
const jobs = new Map<string, Job>()
let renderer: WebGLRenderer | null = null
let camera: Camera | null = null
let scene: Scene | null = null
const transcoders = new WeakSet<object>()

/**
 * Load through R3F's own cache. `useLoader` is not a React hook under the hood: it calls suspend-react's
 * `suspend()` with the key `[LoaderClass, ...urls]`, which returns the cached result, throws the pending promise,
 * or throws the load error. Calling it here creates the exact entry `useLoader` / drei's `useTexture`, `useKTX2`
 * and `useGLTF` read later, so they get the same object with no second request. (Same in R3F 8 and 9.)
 */
function loadCached(
  Proto: LoaderClass,
  url: string | string[],
  extensions: Extensions,
  onProgress?: (e: ProgressEvent) => void
) {
  const attempt = (): Promise<any> => {
    try {
      return Promise.resolve((useLoader as any)(Proto, url, extensions, onProgress))
    } catch (thrown: any) {
      if (thrown && typeof thrown.then === 'function') return thrown.then(attempt)
      return Promise.reject(thrown)
    }
  }
  return attempt()
}

function texturesOf(asset: any): Texture[] {
  if (!asset) return []
  if (asset.isTexture) return [asset]
  const textures = new Set<Texture>()
  asset.scene?.traverse((obj: any) => {
    const materials = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : []
    for (const material of materials) {
      for (const value of Object.values(material)) if ((value as any)?.isTexture) textures.add(value as Texture)
    }
  })
  return Array.from(textures)
}

async function warmup(asset: any): Promise<void> {
  if (!renderer) return
  if (Array.isArray(asset)) {
    for (const item of asset) await warmup(item)
    return
  }
  // https://github.com/mrdoob/three.js/issues/22696: upload now instead of during the first frame that uses it
  for (const texture of texturesOf(asset)) renderer.initTexture(texture)
  // three r158+: compile shaders without blocking (KHR_parallel_shader_compile). r162+ takes the target scene
  // so lights and fog match. Older three has only the blocking compile(), which we skip.
  const compileAsync = (renderer as any).compileAsync
  if (asset?.scene && compileAsync && camera) await compileAsync.call(renderer, asset.scene, camera, scene)
}

function setAsset(key: string, patch: Partial<AssetState>) {
  updateAssets((assets) => {
    if (assets[key]) assets[key] = { ...assets[key], ...patch }
  })
}

// Send the request. Safe during render: it only touches R3F's cache and the network, never React state.
function request(job: Job) {
  if (job.request) return job.request
  const { url, type } = job.entry
  // progress events carry no URL, so they can't be split between the files of an array entry
  const onProgress = Array.isArray(url)
    ? undefined
    : (e: ProgressEvent) => {
        const patch: Partial<AssetState> = { bytesLoaded: e.loaded }
        if (!job.entry.size && e.lengthComputable && e.total) patch.bytesTotal = e.total
        setAsset(job.key, patch)
      }
  job.request = job.Proto
    ? loadCached(job.Proto, url, job.extensions, onProgress)
    : Promise.reject(new Error(`No loader for ${type} asset ${url}: pass loaders={{ ${type}: LoaderClass }}`))
  // handled in start(), which may run a little later (after commit)
  job.request.catch(() => {})
  return job.request
}

// Track the request in the store, warm up the GPU and settle
function start(job: Job) {
  if (job.started) return
  job.started = true
  const { url, configure } = job.entry
  const key = job.key
  setAsset(key, { status: 'loading' })
  request(job)
    .then(
      async (data) => {
        try {
          configure?.(data)
          if (job.warmup) await warmup(data)
        } catch (error) {
          // the asset is usable without the warm-up: report it, don't hold up `ready`
          console.warn(`PreloadAssets: preparing ${url} failed`, error)
        }
        setAsset(key, { status: 'loaded', data })
      },
      (error) => setAsset(key, { status: 'error', error: String(error?.message || error) })
    )
    .then(afterSettle)
}

function afterSettle() {
  // frameloop="demand": nothing else would draw the asset until the next scroll
  requestRender()
  invalidate()
  if (criticalPending()) return
  markReady()
  for (const job of jobs.values()) start(job)
}

// Add the jobs to the store and start the ones that may start. Idempotent.
function register(list: Job[]) {
  updateAssets((assets) => {
    for (const { entry, key } of list) {
      assets[key] ??= {
        url: entry.url,
        type: entry.type,
        group: entry.group,
        status: 'queued',
        bytesLoaded: 0,
        bytesTotal: entry.size,
      }
    }
  })
  const ready = usePreloader.getState().ready
  for (const job of list) if (job.entry.group === 'critical' || ready) start(job)
  if (!criticalPending()) afterSettle()
}

function normalize(asset: string | AssetEntry, props: PreloadAssetsProps, gl: WebGLRenderer): Job {
  const entry = typeof asset === 'string' ? { url: asset } : asset
  const type = entry.type || inferType(Array.isArray(entry.url) ? entry.url[0] : entry.url)
  const Proto = entry.loader || props.loaders?.[type] || DEFAULT_LOADERS[type]
  const typeExtensions = props.extensions?.[type]
  const extensions = (loader: any) => {
    if (type === 'ktx2') {
      if (!props.transcoderPath) throw new Error('PreloadAssets: ktx2 assets need a transcoderPath')
      loader.setTranscoderPath(props.transcoderPath)
      // KTX2Loader can't pick a GPU format without the renderer. drei's useKTX2.preload skips this and fails.
      loader.detectSupport(gl)
      // fetch the transcoder now, in parallel with the textures, instead of after the first texture arrives
      if (!transcoders.has(loader)) {
        transcoders.add(loader)
        // a failure here also fails the ktx2 loads, which report it
        loader.init?.()?.catch?.(() => {})
      }
    }
    typeExtensions?.(loader)
    entry.extensions?.(loader)
  }
  return {
    entry: { ...entry, type, group: entry.group || 'critical' },
    key: assetKey(entry.url),
    Proto,
    extensions,
    warmup: props.warmup !== false,
    started: false,
  }
}

/**
 * Loads a manifest of assets inside the GlobalCanvas, with a reliable ready signal (`usePreloader`, `assetsReady()`).
 * Critical assets start at once. Deferred assets start when every critical asset has settled.
 * Place it before the content that reads the assets, so its requests go out first.
 */
export function PreloadAssets(props: PreloadAssetsProps) {
  const gl = useThree((s) => s.gl)
  const cam = useThree((s) => s.camera)
  const globalScene = useThree((s) => s.scene)
  renderer = gl
  camera = cam
  scene = globalScene

  // Create jobs and send critical requests during render: hooks further down the tree (useKTX2, useGLTF)
  // suspend in the same render pass, and whichever request goes first owns the cache entry and loader setup.
  const keys = props.assets.map((a) => (typeof a === 'string' ? a : assetKey(a.url)))
  const manifest = useMemo(() => {
    const ready = usePreloader.getState().ready
    const list = props.assets.map((asset) => {
      const fresh = normalize(asset, props, gl)
      const job = jobs.get(fresh.key) || fresh
      jobs.set(job.key, job)
      if (job.entry.group === 'critical' || ready) request(job)
      return job
    })
    // Register right after this render, without waiting for the commit. R3F's <Canvas> wraps its children in a
    // Suspense boundary: a scene that suspends without its own boundary holds back the commit of everything in the
    // canvas, and progress would stay at 0 until it resolved. A microtask runs outside React's render, so updating
    // the store there is safe. The requests are already out, so registering them is right even if React throws
    // this render away.
    queueMicrotask(() => register(list))
    return list
    // the manifest is read when the URLs change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, keys.join('\n\n')])

  useLayoutEffect(() => register(manifest), [manifest])

  const onReady = useRef(props.onReady)
  onReady.current = props.onReady
  useLayoutEffect(() => {
    const call = () => onReady.current?.()
    if (usePreloader.getState().ready) return call()
    return usePreloader.subscribe(
      (ready: boolean) => ready && call(),
      (s) => s.ready
    )
  }, [])

  return null
}
