// Moments of the first load, in performance.now() milliseconds. Written by the Loader, shown on the Loading page.
export const timeline = {
  ready: 0, // usePreloader().ready turned true: critical assets loaded and uploaded
  compiled: 0, // compileScene() resolved
  intro: 0, // the loader started to leave
  compileMs: 0,
}
