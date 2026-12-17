import { Suspense, type RefObject } from 'react'
import { useImageAsTexture, useScrollRig } from '@14islands/r3f-scroll-rig'
import { StickyScrollScene } from '@14islands/r3f-scroll-rig/powerups'
import { useThree } from '@react-three/fiber'
import { MathUtils, SRGBColorSpace } from 'three'

import { ImagePlane } from './ImagePlane'
import type { ImageMaterial } from './ImageMaterial'

/** Progress through the sticky phase of a sticky area: 0 when it starts sticking, 1 when it lets go */
export function stickyProgress(viewport: number, areaHeight: number, viewportHeight: number) {
  return MathUtils.clamp((viewport - 1) / Math.max(0.0001, areaHeight / viewportHeight - 1), 0, 1)
}

// when each image after the first one covers the previous: [start, end] in sticky progress
const WINDOWS = [
  [0, 0],
  [0.22, 0.42],
  [0.58, 0.78],
]

/**
 * StickyScrollScene (powerups) keeps a mesh fixed while its position: sticky element sticks. The children get the
 * scrollState of the whole sticky area, which drives a sequence of three photos, each one closing over the last in
 * horizontal blinds.
 */
export function SequenceScene({ track, imgs }: { track: RefObject<HTMLElement>; imgs: RefObject<HTMLImageElement>[] }) {
  return (
    <StickyScrollScene track={track}>
      {(props: any) => (
        <group>
          {imgs.map((img, i) => (
            <Suspense key={i} fallback={null}>
              <SequenceImage img={img} index={i} {...props} />
            </Suspense>
          ))}
        </group>
      )}
    </StickyScrollScene>
  )
}

function SequenceImage({ img, index, scale, parentScale, scrollState, inViewport }: any) {
  const texture = useImageAsTexture(img)
  texture.colorSpace = SRGBColorSpace
  const size = useThree((s) => s.size)
  const { scaleMultiplier } = useScrollRig()

  const onFrame = (m: ImageMaterial) => {
    const t = stickyProgress(scrollState.viewport, parentScale[1] / scaleMultiplier, size.height)
    const [a, b] = WINDOWS[index]
    m.uniforms.uReveal.value = index === 0 ? 1 : MathUtils.smoothstep(t, a, b)
    // each image drifts while it is on top
    m.uniforms.uZoom.value = 0.08 * (1 - MathUtils.smoothstep(t, a, Math.min(1, b + 0.3)))
  }

  return (
    <group position-z={index * 0.01}>
      <ImagePlane
        texture={texture}
        scale={scale}
        scrollState={scrollState}
        inViewport={inViewport}
        revealOn="none"
        slats={9}
        parallax={0}
        bend={0.02}
        onFrame={onFrame}
      />
    </group>
  )
}
