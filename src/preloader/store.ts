import { create } from 'zustand'

export type AssetType = 'texture' | 'ktx2' | 'gltf' | 'file'
export type AssetGroup = 'critical' | 'deferred'
export type AssetStatus = 'queued' | 'loading' | 'loaded' | 'error'

export type AssetState = {
  url: string | string[]
  type: AssetType
  group: AssetGroup
  status: AssetStatus
  // bytes received so far, from the loader's progress events (only loaders built on FileLoader send them)
  bytesLoaded: number
  // declared `size`, else the response's Content-Length once known
  bytesTotal?: number
  data?: any
  error?: string
}

export type AssetError = { url: string | string[]; message: string }

export type PreloaderState = {
  /** true once every critical asset has loaded (or failed) and its textures are on the GPU. Never goes back to false. */
  ready: boolean
  /** 0..1 over the critical assets, weighted by bytes. Never decreases. Exactly 1 when `ready` turns true. */
  progress: number
  /** settled (loaded or failed) critical assets */
  loaded: number
  /** registered critical assets */
  total: number
  errors: AssetError[]
  /** deferred assets: settled and registered */
  deferred: { loaded: number; total: number }
  assets: Record<string, AssetState>
}

export const usePreloader = create<PreloaderState>(() => ({
  ready: false,
  progress: 0,
  loaded: 0,
  total: 0,
  errors: [],
  deferred: { loaded: 0, total: 0 },
  assets: {},
}))

/** Store key of a manifest entry: the URL, or the URLs of an array entry joined in order */
export const assetKey = (url: string | string[]) => (Array.isArray(url) ? url.join('\n') : url)

const settled = (a: AssetState) => a.status === 'loaded' || a.status === 'error'

// Fraction of the critical group that has arrived, weighted by bytes.
// Assets without a known size count as the average known size (or 1 when no size is known: file-count progress).
// An array entry without a size counts as that many files.
function computeProgress(assets: AssetState[]) {
  if (!assets.length) return 1
  const known = assets.filter((a) => a.bytesTotal)
  const fallback = known.length ? known.reduce((sum, a) => sum + a.bytesTotal!, 0) / known.length : 1
  let total = 0
  let done = 0
  for (const a of assets) {
    const weight = a.bytesTotal || fallback * (Array.isArray(a.url) ? a.url.length : 1)
    total += weight
    if (settled(a)) done += weight
    else if (a.bytesTotal) done += Math.min(a.bytesLoaded, a.bytesTotal)
  }
  return total ? done / total : 0
}

/** Recompute the derived fields after `assets` changed. `ready` is set separately, after GPU warm-up. */
export function updateAssets(change: (assets: Record<string, AssetState>) => void) {
  usePreloader.setState((state) => {
    const assets = { ...state.assets }
    change(assets)
    const all = Object.values(assets)
    const critical = all.filter((a) => a.group === 'critical')
    const deferred = all.filter((a) => a.group === 'deferred')
    // monotonic, and held below 1 until `ready`: a loading screen must not show 100% and then wait
    const progress = state.ready ? 1 : Math.max(state.progress, Math.min(computeProgress(critical), 0.999))
    return {
      assets,
      progress,
      loaded: critical.filter(settled).length,
      total: critical.length,
      errors: all.filter((a) => a.status === 'error').map((a) => ({ url: a.url, message: a.error || 'failed' })),
      deferred: { loaded: deferred.filter(settled).length, total: deferred.length },
    }
  })
}

export const criticalPending = () =>
  Object.values(usePreloader.getState().assets).some((a) => a.group === 'critical' && !settled(a))

let resolveReady: () => void
const readyPromise = new Promise<void>((resolve) => (resolveReady = resolve))

export function markReady() {
  if (usePreloader.getState().ready) return
  usePreloader.setState({ ready: true, progress: 1 })
  resolveReady()
}

/** Resolves when the critical assets are ready (see `usePreloader().ready`). */
export const assetsReady = () => readyPromise
