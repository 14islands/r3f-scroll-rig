const params = new URLSearchParams(window.location.search)

export const isTouch = window.matchMedia('(pointer: coarse)').matches
export const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** ?grains=1048576 for a big GPU */
export const grains = Math.min(Math.max(Number(params.get('grains')) || (isTouch ? 98304 : 262144), 8192), 2097152)

/** One in so many grains carries mass to the grid: always about 65,000 of them */
export const stride = Math.max(1, Math.round(grains / 65536))

export const overscan = isTouch ? 0.25 : 0

let asked: Promise<boolean> | undefined
/** The simulation needs compute shaders with atomics. WebGPURenderer's WebGL 2 fallback doesn't have those */
export const hasWebGPU = () =>
  (asked ??= (async () => {
    const adapter = await (navigator as any).gpu?.requestAdapter({ powerPreference: 'high-performance' })
    return !!adapter
  })().catch(() => false))
