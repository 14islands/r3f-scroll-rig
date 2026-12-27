// Global config

// avoid Three types to ease tree shaking
type PreloadCallback = (gl: any, scene: any, camera: any) => void
// minimal Lenis shape, avoids a runtime import
type SmoothScrollbarInstance = { isScrolling: boolean | 'native' | 'smooth' }

export const config = {
  // Execution order for useFrames (highest = last render)
  PRIORITY_PRELOAD: 0,
  PRIORITY_SCISSORS: 1,
  PRIORITY_VIEWPORTS: 1,
  PRIORITY_GLOBAL: 1000,

  DEFAULT_SCALE_MULTIPLIER: 1,

  // Global rendering props
  preloadQueue: [] as PreloadCallback[],

  // Layers requested for the next global render pass, as a three.js Layers bitmask (0 = no request).
  // Kept outside the zustand store: it changes every frame and nothing needs to re-render on it.
  globalRenderMask: 0,

  // Set by renderScissor/renderViewport when they drew in the current frame (reset by GlobalRenderer)
  scenePassRendered: false,

  // WebGPURenderer only: the canvas still shows the last frame, and the first pass of this one has to clear it
  clearPending: false,

  // Extra canvas height above and below the viewport, as a fraction of the viewport height
  // (`overscan` on the GlobalCanvas)
  overscan: 0,

  // Lenis instances driven by the R3F frameloop (see ScrollbarFrameloop)
  smoothScrollbars: new Set<SmoothScrollbarInstance>(),
}
