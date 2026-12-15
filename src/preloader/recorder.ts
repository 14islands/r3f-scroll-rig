import { DefaultLoadingManager, LoaderUtils } from 'three'
import type { WebGLRenderer, Object3D, Texture } from 'three'

import { usePreloader, AssetGroup, AssetType } from './store'
import { inferType } from './inferType'

export type RecordedLoad = {
  url: string
  type: AssetType
  /** ms since the page started (performance.now()) */
  startedAt: number
  /** started after `ready`: a candidate for the deferred group */
  afterReady: boolean
  /** in a <PreloadAssets> manifest */
  listed: boolean
  /** bytes, from the Resource Timing API when the browser exposes them (same origin, or Timing-Allow-Origin) */
  size?: number
}

export type AssetReport = {
  /** every URL a three.js loader started, in order. Files inside a glTF and decoder files are left out */
  loads: RecordedLoad[]
  /** loaded, but not in any manifest */
  unlisted: RecordedLoad[]
  /**
   * in a manifest and loaded, but referenced by none of the scenes rendered since recording started, as they are
   * at the time of the report (textures, ktx2, gltf). An asset whose mesh has since gone (a finished intro) shows up too.
   */
  unused: string[]
  /** manifest suggestion: listed and unlisted loads, in load order, with group and size */
  manifest: { url: string; group: AssetGroup; size?: number }[]
}

type Options = {
  /** console.warn a summary when unlisted assets load (debounced). Default true */
  warn?: boolean
}

// Loads that are not app assets: decoders and transcoders, inline data, and useImageAsTexture's label
const IGNORE = /^(data|blob):|basis_transcoder|draco_(decoder|wasm_wrapper)|\s/

let active = false
let options: Options = {}
const loads = new Map<string, RecordedLoad>()
// URLs resolved from inside another file (glTF images and buffers): loaded by that file, not by the app
const subResources = new Set<string>()
const renderedScenes = new Set<Object3D>()
const attached = new WeakSet<WebGLRenderer>()
let warnTimer: ReturnType<typeof setTimeout> | undefined
const warned = new Set<string>()

function listedUrls() {
  const urls = new Set<string>()
  for (const asset of Object.values(usePreloader.getState().assets)) {
    for (const url of Array.isArray(asset.url) ? asset.url : [asset.url]) urls.add(url)
  }
  return urls
}

function sizeOf(url: string) {
  if (typeof performance === 'undefined') return undefined
  const href = new URL(url, location.href).href
  const entries = performance.getEntriesByName(href) as PerformanceResourceTiming[]
  const size = entries.find((e) => e.encodedBodySize > 0)?.encodedBodySize
  return size || undefined
}

function scheduleWarning() {
  if (options.warn === false) return
  clearTimeout(warnTimer)
  warnTimer = setTimeout(() => {
    const fresh = assetReport().unlisted.filter((load) => !warned.has(load.url))
    if (!fresh.length) return
    fresh.forEach((load) => warned.add(load.url))
    console.warn(
      `[r3f-scroll-rig] ${fresh.length} asset(s) loaded that are not in <PreloadAssets>:\n` +
        fresh.map((l) => `  ${l.url}${l.afterReady ? ' (after ready)' : ''}`).join('\n') +
        '\nCall window.__scrollRigAssets() for a manifest.'
    )
  }, 1000)
}

/**
 * Development helper: records every URL three.js loaders start (through DefaultLoadingManager), and compares them
 * with the <PreloadAssets> manifest. Call it before the app renders, e.g. at the top of your entry file:
 *
 *   if (process.env.NODE_ENV === 'development') recordAssets()
 *
 * Then read `assetReport()` (or `window.__scrollRigAssets()` in the console).
 */
export function recordAssets(opts: Options = {}) {
  options = opts
  if (active) return
  active = true

  const itemStart = DefaultLoadingManager.itemStart
  DefaultLoadingManager.itemStart = function (url: string) {
    if (!IGNORE.test(url) && !loads.has(url)) {
      loads.set(url, {
        url,
        type: inferType(url),
        startedAt: performance.now(),
        afterReady: usePreloader.getState().ready,
        listed: false,
      })
      scheduleWarning()
    }
    return itemStart.call(this, url)
  }

  const resolveURL = LoaderUtils.resolveURL
  LoaderUtils.resolveURL = function (url: string, path: string) {
    const resolved = resolveURL.call(this, url, path)
    subResources.add(resolved)
    return resolved
  }

  if (typeof window !== 'undefined') (window as any).__scrollRigAssets = assetReport
}

/** Called by <PreloadAssets>: remember which scenes are rendered, to find unused assets */
export function attachRecorder(gl: WebGLRenderer) {
  if (!active || attached.has(gl)) return
  attached.add(gl)
  const render = gl.render
  gl.render = function (scene: Object3D, camera: any) {
    renderedScenes.add(scene)
    return render.call(this, scene, camera)
  }
}

function usedByRenderedScenes() {
  const textures = new Set<Texture>()
  const geometries = new Set<any>()
  // a texture, or an array of them (e.g. a `uniform sampler2D uTextures[4]`)
  const add = (value: any) => {
    if (value?.isTexture) textures.add(value)
    else if (Array.isArray(value)) for (const item of value) if (item?.isTexture) textures.add(item)
  }
  for (const scene of renderedScenes) {
    scene.traverse((obj: any) => {
      if (obj.geometry) geometries.add(obj.geometry)
      const materials = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : []
      for (const material of materials) {
        for (const value of Object.values(material)) add(value)
        for (const uniform of Object.values(material.uniforms || {})) add((uniform as any)?.value)
      }
    })
  }
  return { textures, geometries }
}

function isUsed(data: any, used: ReturnType<typeof usedByRenderedScenes>): boolean | undefined {
  if (!data) return undefined
  if (Array.isArray(data)) return data.some((item) => isUsed(item, used))
  if (data.isTexture) return used.textures.has(data)
  if (data.scene) {
    // glTF: clones share geometries with the original
    let found = false
    data.scene.traverse((obj: any) => {
      if (obj.geometry && used.geometries.has(obj.geometry)) found = true
    })
    return found
  }
  return undefined // plain files: can't tell
}

export function assetReport(): AssetReport {
  const listed = listedUrls()
  const all = Array.from(loads.values())
    .filter((load) => !subResources.has(load.url))
    .map((load) => ({ ...load, listed: listed.has(load.url), size: load.size ?? sizeOf(load.url) }))

  const unused: string[] = []
  if (renderedScenes.size) {
    const used = usedByRenderedScenes()
    for (const asset of Object.values(usePreloader.getState().assets)) {
      if (asset.status !== 'loaded') continue
      if (isUsed(asset.data, used) === false) unused.push(...(Array.isArray(asset.url) ? asset.url : [asset.url]))
    }
  }

  const state = usePreloader.getState().assets
  const groupOf = (url: string) =>
    Object.values(state).find((a) => (Array.isArray(a.url) ? a.url.includes(url) : a.url === url))?.group
  return {
    loads: all,
    unlisted: all.filter((load) => !load.listed),
    unused,
    manifest: all.map((load) => {
      const group = groupOf(load.url) || (load.afterReady ? 'deferred' : 'critical')
      return load.size ? { url: load.url, group, size: load.size } : { url: load.url, group }
    }),
  }
}
