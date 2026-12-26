// R3F side of the harness: frame probe, draw call counters and pixel based alignment checks.
import React, { useEffect, useLayoutEffect, useMemo, useRef, ComponentProps, ReactNode } from 'react'
import { addEffect, addAfterEffect, invalidate, useThree } from '@react-three/fiber'
import { Vector4 } from 'three'
import type { WebGLRenderer, Scene, Camera, Mesh } from 'three'
import { GlobalCanvas, useCanvasStore } from '@14islands/r3f-scroll-rig'

import { rig as core, param, params, num, bool } from './harness-core'

export * from './harness-core'

// ---------------------------------------------------------------------------
// Frame probe

export type Pass = {
  kind: 'render' | 'clear' | 'clearDepth'
  scene?: 'global' | 'scene' | 'object' // the global scene, another Scene (portal, viewport) or a bare object (fullscreen quad)
  layers?: number
  calls?: number // draw calls issued by this pass
  scissor?: boolean
  viewport?: number[]
  target?: boolean // rendered into a render target
}

export type Frame = {
  i: number
  t: number
  scrollY: number
  scrollX: number
  lenis?: number
  calls: number
  triangles: number
  passes: Pass[]
  align?: AlignResult[]
}

let gl: WebGLRenderer | null = null
let globalScene: Scene | null = null
let current: Frame | null = null
let recording: { align: boolean; frames: Frame[] } | null = null
const frameWaiters: (() => void)[] = []

const rig = Object.assign(core, {
  store: useCanvasStore,
  lenis: () => useCanvasStore.getState().__lenis as any,
  lastFrame: null as Frame | null,
  strayPasses: [] as Pass[], // gl calls outside the R3F frameloop

  startRecording({ align = false }: { align?: boolean } = {}) {
    recording = { align, frames: [] }
  },
  stopRecording(): Frame[] {
    const frames = recording?.frames || []
    recording = null
    return frames
  },
  // resolves after the next R3F frame (and requests one)
  nextFrame(request = true) {
    return new Promise<void>((resolve) => {
      frameWaiters.push(resolve)
      if (request) invalidate()
    })
  },
  pixel(x: number, y: number) {
    const region = readRegion(x, y, 1, 1)
    return region ? Array.from(region.get(0, 0)) : null
  },
  measure(target: string | Element, color?: string) {
    const el = typeof target === 'string' ? document.querySelector(target) : target
    if (!el) throw new Error(`measure: no element ${target}`)
    return measure(el, color)
  },
  snapshot() {
    return measureAll()
  },
  // bounding box and count of pixels matching `color` inside a CSS px rect
  ink(rect: { left: number; top: number; width: number; height: number }, color: string) {
    const region = readRegion(rect.left, rect.top, rect.width, rect.height)
    if (!region) return null
    const rgb = hexToRgb(color)
    let count = 0
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (let y = 0; y < region.h; y++) {
      for (let x = 0; x < region.w; x++) {
        if (!matches(region.get(x, y), rgb)) continue
        count++
        minX = Math.min(minX, x)
        maxX = Math.max(maxX, x + 1)
        minY = Math.min(minY, y)
        maxY = Math.max(maxY, y + 1)
      }
    }
    if (!count) return { count, box: null }
    const s = 1 / region.ratio
    return {
      count,
      box: {
        left: region.left + minX * s,
        right: region.left + maxX * s,
        top: region.top + minY * s,
        bottom: region.top + maxY * s,
      },
    }
  },
})

// The canvas keeps its pixels between frames (preserveDrawingBuffer) so tests can read them at rest.
// Browsers hand a fresh, cleared buffer to every frame that draws, so emulate that: clear before the first draw.
let freshBuffer = false

addEffect((t: number) => {
  rig.frame++
  rig.lastFrameAt = performance.now()
  freshBuffer = true
  gl?.info.reset()
  current = { i: rig.frame, t, scrollY: 0, scrollX: 0, calls: 0, triangles: 0, passes: [] }
})

addAfterEffect(() => {
  const frame = current
  current = null
  if (!frame) return
  frame.scrollY = window.scrollY
  frame.scrollX = window.scrollX
  frame.lenis = rig.lenis()?.animatedScroll
  if (gl) {
    frame.calls = gl.info.render.calls
    frame.triangles = gl.info.render.triangles
  }
  if (recording) {
    if (recording.align) frame.align = measureAll()
    recording.frames.push(frame)
  }
  rig.lastFrame = frame
  if (gl && !rig.ready) rig.ready = true
  frameWaiters.splice(0).forEach((resolve) => resolve())
})

function install(renderer: WebGLRenderer, scene: Scene) {
  gl = renderer
  globalScene = scene
  // count draw calls for the whole frame, not per gl.render() call
  renderer.info.autoReset = false

  const log = (pass: Pass) => (current ? current.passes.push(pass) : rig.strayPasses.push(pass))
  const { render, clear, clearDepth } = renderer
  let inRender = false

  const v = new Vector4()
  const clearBuffer = () => {
    if (!freshBuffer) return
    freshBuffer = false
    const target = renderer.getRenderTarget()
    const scissorTest = renderer.getScissorTest()
    renderer.setRenderTarget(null)
    renderer.setScissorTest(false)
    clear.call(renderer, true, true, true)
    renderer.setScissorTest(scissorTest)
    renderer.setRenderTarget(target)
  }
  renderer.render = function (object: Scene, camera: Camera) {
    clearBuffer()
    const before = this.info.render.calls
    const scissor = this.getScissorTest()
    this.getViewport(v)
    inRender = true
    try {
      render.call(this, object, camera)
    } finally {
      inRender = false
    }
    log({
      kind: 'render',
      scene: object === globalScene ? 'global' : (object as any).isScene ? 'scene' : 'object',
      layers: camera.layers.mask,
      calls: this.info.render.calls - before,
      scissor,
      viewport: [v.x, v.y, v.z, v.w],
      target: !!this.getRenderTarget(),
    })
  }
  renderer.clear = function (...args: any[]) {
    if (!inRender) {
      clearBuffer()
      log({ kind: 'clear' })
    }
    return clear.apply(this, args as any)
  }
  renderer.clearDepth = function () {
    if (inRender) return clearDepth.call(this)
    clearBuffer()
    log({ kind: 'clearDepth' })
    // three implements clearDepth() as this.clear(false, true, false): don't log that as a second pass
    inRender = true
    try {
      return clearDepth.call(this)
    } finally {
      inRender = false
    }
  }
  return () => {
    renderer.render = render
    renderer.clear = clear
    renderer.clearDepth = clearDepth
    if (gl === renderer) gl = null
  }
}

function Probe() {
  const renderer = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const get = useThree((s) => s.get)
  ;(rig as any).three = get // R3F root state, for debugging and assertions
  useLayoutEffect(() => install(renderer, scene), [renderer, scene])
  useEffect(() => {
    invalidate()
  }, [])
  return null
}

// ---------------------------------------------------------------------------
// Pixels

const hexToRgb = (hex: string) => {
  const n = parseInt(hex.replace('#', ''), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const matches = (px: ArrayLike<number>, rgb: number[]) =>
  px[3] > 200 && Math.abs(px[0] - rgb[0]) <= 24 && Math.abs(px[1] - rgb[1]) <= 24 && Math.abs(px[2] - rgb[2]) <= 24

// Read a rect of the drawing buffer given in CSS px. Requires preserveDrawingBuffer outside the frame.
function readRegion(left: number, top: number, width: number, height: number) {
  if (!gl) return null
  const ctx = gl.getContext()
  const canvasRect = (ctx.canvas as HTMLCanvasElement).getBoundingClientRect()
  const ratio = ctx.drawingBufferWidth / canvasRect.width
  const bufW = ctx.drawingBufferWidth
  const bufH = ctx.drawingBufferHeight
  const x0 = Math.max(0, Math.min(bufW - 1, Math.floor((left - canvasRect.left) * ratio)))
  const y0 = Math.max(0, Math.min(bufH - 1, Math.floor((top - canvasRect.top) * ratio)))
  const w = Math.max(1, Math.min(bufW - x0, Math.round(width * ratio)))
  const h = Math.max(1, Math.min(bufH - y0, Math.round(height * ratio)))
  const buf = new Uint8Array(w * h * 4)
  gl.setRenderTarget(null)
  ctx.readPixels(x0, bufH - y0 - h, w, h, ctx.RGBA, ctx.UNSIGNED_BYTE, buf)
  return {
    w,
    h,
    ratio,
    left: canvasRect.left + x0 / ratio,
    top: canvasRect.top + y0 / ratio,
    // x, y from the region's top left corner
    get: (x: number, y: number) => buf.subarray(((h - 1 - y) * w + x) * 4, ((h - 1 - y) * w + x) * 4 + 4),
  }
}

function findRuns(n: number, match: (i: number) => boolean) {
  const runs: [number, number][] = []
  let start = -1
  for (let i = 0; i < n; i++) {
    const m = match(i)
    if (m && start < 0) start = i
    if (!m && start >= 0) {
      runs.push([start, i])
      start = -1
    }
  }
  if (start >= 0) runs.push([start, n])
  return runs
}

// pick the run overlapping [a, b] the most
function pickRun(runs: [number, number][], a: number, b: number) {
  let best: [number, number] | null = null
  let bestScore = -Infinity
  for (const run of runs) {
    const overlap = Math.min(run[1], b) - Math.max(run[0], a)
    const score = overlap > 0 ? overlap : -Math.abs((run[0] + run[1]) / 2 - (a + b) / 2) - 1e6
    if (score > bestScore) {
      bestScore = score
      best = run
    }
  }
  return best
}

export type AlignResult = {
  id: string
  offscreen?: boolean
  missing?: boolean // DOM element is visible but its color was not found
  visiblePx?: number // smallest visible extent of the DOM element along a measured axis
  dom?: { top: number; bottom: number; left: number; right: number } // visible part of the DOM rect
  gl?: { top?: number; bottom?: number; left?: number; right?: number }
  err?: number // worst edge distance in px
}

function measure(el: Element, colorOverride?: string): AlignResult {
  const id = el.id || el.getAttribute('data-gl') || '?'
  if (!gl) return { id, missing: true }
  const canvasRect = (gl.getContext().canvas as HTMLCanvasElement).getBoundingClientRect()
  const rgb = hexToRgb(colorOverride || el.getAttribute('data-gl')!)
  const axis = el.getAttribute('data-gl-axis') || 'both'
  const r = el.getBoundingClientRect()
  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))
  const dom = {
    top: clamp(r.top, canvasRect.top, canvasRect.bottom),
    bottom: clamp(r.bottom, canvasRect.top, canvasRect.bottom),
    left: clamp(r.left, canvasRect.left, canvasRect.right),
    right: clamp(r.right, canvasRect.left, canvasRect.right),
  }
  const result: AlignResult = { id, dom, gl: {}, err: 0 }
  if (dom.bottom - dom.top < 1 || dom.right - dom.left < 1) return { id, offscreen: true }

  const sizes: number[] = []
  if (axis === 'y' || axis === 'both') {
    const col = readRegion((dom.left + dom.right) / 2, canvasRect.top, 1, canvasRect.height)!
    const runs = findRuns(col.h, (i) => matches(col.get(0, i), rgb)).map(
      ([a, b]) => [col.top + a / col.ratio, col.top + b / col.ratio] as [number, number]
    )
    const run = pickRun(runs, dom.top, dom.bottom)
    sizes.push(dom.bottom - dom.top)
    if (!run) result.missing = true
    else {
      result.gl!.top = run[0]
      result.gl!.bottom = run[1]
      result.err = Math.max(result.err!, Math.abs(run[0] - dom.top), Math.abs(run[1] - dom.bottom))
    }
  }
  if (axis === 'x' || axis === 'both') {
    const row = readRegion(canvasRect.left, (dom.top + dom.bottom) / 2, canvasRect.width, 1)!
    const runs = findRuns(row.w, (i) => matches(row.get(i, 0), rgb)).map(
      ([a, b]) => [row.left + a / row.ratio, row.left + b / row.ratio] as [number, number]
    )
    const run = pickRun(runs, dom.left, dom.right)
    sizes.push(dom.right - dom.left)
    if (!run) result.missing = true
    else {
      result.gl!.left = run[0]
      result.gl!.right = run[1]
      result.err = Math.max(result.err!, Math.abs(run[0] - dom.left), Math.abs(run[1] - dom.right))
    }
  }
  result.visiblePx = Math.min(...sizes)
  if (result.missing) result.err = Infinity
  return result
}

function measureAll() {
  return Array.from(document.querySelectorAll('[data-gl]'))
    .map((el) => measure(el))
    .filter((r) => !r.offscreen)
}

// ---------------------------------------------------------------------------
// Canvas & meshes

type GlobalCanvasProps = ComponentProps<typeof GlobalCanvas>

// GlobalCanvas with deterministic pixels: dpr 1, no antialiasing, no tone mapping, readable buffer
// ?page, ?page=0, ?page=touch. Without the param the canvas keeps its default
export const pageParam = () => (param('page') === 'touch' ? 'touch' : params.has('page') ? bool('page') : undefined)

export function TestCanvas({ children, gl: glProps, ...props }: GlobalCanvasProps) {
  const frameloop = param('frameloop', 'demand') as any
  return (
    <GlobalCanvas
      dpr={1}
      flat
      frameloop={frameloop}
      gl={{ antialias: false, failIfMajorPerformanceCaveat: false, preserveDrawingBuffer: true, ...(glProps as any) }}
      style={{ pointerEvents: 'none' }}
      // any scenario: ?overscan=0.25, ?page, ?page=touch
      overscan={params.has('overscan') ? num('overscan') : undefined}
      scrollWithPage={pageParam()}
      onError={(e: any) => {
        rig.event('canvas-error', { message: String(e?.message || e) })
        rig.ready = true
      }}
      {...props}
    >
      {typeof children === 'function'
        ? (globalChildren: ReactNode) => (
            <>
              <Probe />
              {(children as any)(globalChildren)}
            </>
          )
        : ((
            <>
              <Probe />
              {children}
            </>
          ) as any)}
    </GlobalCanvas>
  )
}

let instances = 0
export function useMountLog(name: string) {
  const id = useMemo(() => ++instances, [])
  rig.count('render:' + name)
  useEffect(() => {
    rig.event('mount', { name, id })
    rig.count('mount:' + name)
    return () => {
      rig.event('unmount', { name, id })
      rig.count('unmount:' + name)
    }
  }, [])
  return id
}

// Plane filling the tracked element, in a solid color
export function BoxMesh({
  name,
  color,
  scale,
  inactive,
  z = 0,
  layers,
}: {
  name: string
  color: string
  scale: any
  inactive?: boolean
  z?: number
  layers?: number
  [key: string]: any
}) {
  const ref = useRef<Mesh>(null!)
  useMountLog(name)
  useLayoutEffect(() => {
    rig.objects[name] = ref.current
    return () => {
      if (rig.objects[name] === ref.current) delete rig.objects[name]
    }
  }, [])
  return (
    <mesh ref={ref} scale={scale} position-z={z} visible={!inactive} {...(layers !== undefined ? { layers } : {})}>
      <planeGeometry />
      <meshBasicMaterial color={color} toneMapped={false} />
    </mesh>
  )
}

export { rig, num }
