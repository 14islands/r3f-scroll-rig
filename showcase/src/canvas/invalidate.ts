import { invalidate as invalidateRoots } from '@react-three/fiber'

/**
 * Ask for a frame from anywhere on the page.
 *
 * R3F 9's global `invalidate()` throws while a canvas has no renderer, which is the case after WebGL failed to start.
 * That's when the app switches to plain HTML, and an error in the middle of that takes the page down with it.
 */
export function invalidate() {
  try {
    invalidateRoots()
  } catch {
    // no renderer, so there's no frame to ask for
  }
}
