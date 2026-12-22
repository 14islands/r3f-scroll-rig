import { useEffect, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { GlobalCanvas, PreloadAssets, type AssetEntry } from '@14islands/r3f-scroll-rig'
import { SRGBColorSpace, type Texture } from 'three'

import { Post } from './Post'
import { TweenTicker } from './tween'
import { MotionTicker } from './motion'
import { emitFrame, useStats } from './stage'
import { ChapterImageScene } from '../webgl/ChapterImage'
import { chapters } from '../data/chapters'
import { large, type ImageId } from '../data/images'
import sizes from '../data/sizes.json'
import { useUI } from '../hooks/useUI'
import { dpr, isTouch, overscan } from '../hooks/device'

const params = new URLSearchParams(window.location.search)

const srgb = (texture: Texture) => {
  texture.colorSpace = SRGBColorSpace
}

const entry = (id: ImageId, group: 'critical' | 'deferred'): AssetEntry => {
  const url = large(id)
  const file = url.split('/').pop() as keyof typeof sizes
  return { url, size: sizes[file], group, configure: srgb }
}

/** Photos of the Loading chapter's gallery: they only load when that page asks for them, see `loadDeferred()` */
export const deferredImages: ImageId[] = [
  'concrete-geometric',
  'pine-aerial',
  'seashore-gray',
  'concrete-shadows',
  'blacksand-fog',
  'pine-dark',
  'water-mountains',
  'concrete-diagonal',
  'blacksand-mountains',
  'pine-hillside',
  'oslo-white',
  'dining-chairs',
]

/**
 * The preload manifest. The chapter images are critical: the loader waits for them, and they're on the GPU before the
 * first page shows. Sizes come from the files, so progress is weighted by bytes from the first frame.
 */
export const manifest: AssetEntry[] = [
  ...chapters.map((c) => entry(c.image, 'critical')),
  ...deferredImages.map((id) => entry(id, 'deferred')),
]

/**
 * One canvas for the whole site, behind the DOM.
 *
 * - `globalRender={false}`: <Post> renders the global scene through an EffectComposer instead of the rig.
 * - `frameloop="demand"`: nothing draws while nothing moves. Every animation asks for its frames (see tween.ts).
 * - `scaleMultiplier={0.01}`: 100 px = 1 world unit, comfortable units for lights and 3D models.
 * - `eventSource`: the canvas has `pointer-events: none`, R3F listens on the page wrapper instead, so meshes get
 *   pointer events while the DOM above them stays interactive.
 * - `?nocaveat` lets WebGL run on software renderers (headless browsers, VMs) that the default
 *   `failIfMajorPerformanceCaveat` turns away.
 */
export function Canvas({ eventSource, onError }: { eventSource: RefObject<HTMLElement | null>; onError?: () => void }) {
  // Touch: the browser scrolls the page without waiting for us. A canvas that scrolls with the page stays on its
  // elements. It goes back to fixed while a pinned stage or a page transition holds the screen still.
  const pinned = useUI((s) => s.pinned)
  const touch = { scrollWithPage: isTouch && !pinned, overscan } // typed from the next release

  return (
    <GlobalCanvas
      {...(touch as object)}
      globalRender={false}
      frameloop="demand"
      flat
      shadows="percentage"
      scaleMultiplier={0.01}
      camera={{ fov: 22 }}
      dpr={dpr}
      gl={{
        antialias: true,
        powerPreference: 'high-performance',
        failIfMajorPerformanceCaveat: !params.has('nocaveat'),
      }}
      eventSource={eventSource as RefObject<HTMLElement>}
      eventPrefix="client"
      style={{ pointerEvents: 'none', zIndex: 0 }}
      onError={onError}
    >
      {(globalChildren) => (
        <>
          <PreloadAssets assets={manifest} deferred="manual" />
          {/* persistent chapter images, pre-mounted so pages only hand them a DOM element to follow */}
          {chapters.map((chapter) => (
            <ChapterImageScene key={chapter.path} chapter={chapter} />
          ))}
          {globalChildren}
          <Post />
          <TweenTicker />
          <MotionTicker />
          <StatsCollector />
        </>
      )}
    </GlobalCanvas>
  )
}

/**
 * Renderer counters for the HUD. The composer draws in several passes per frame, so three's per-render reset is off
 * and the counters are reset once at the start of each frame instead.
 */
function StatsCollector() {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    gl.info.autoReset = false
    return () => {
      gl.info.autoReset = true
    }
  }, [gl])

  useFrame(() => gl.info.reset(), -100)

  // after the composer (priority 10) and the viewports (priority 11)
  useFrame(() => {
    const { render, programs, memory } = gl.info
    const next = {
      calls: render.calls,
      triangles: render.triangles,
      programs: programs?.length ?? 0,
      textures: memory.textures,
    }
    const prev = useStats.getState()
    if (
      prev.calls !== next.calls ||
      prev.triangles !== next.triangles ||
      prev.programs !== next.programs ||
      prev.textures !== next.textures
    ) {
      useStats.setState(next)
    }
    emitFrame()
  }, 100)

  return null
}
