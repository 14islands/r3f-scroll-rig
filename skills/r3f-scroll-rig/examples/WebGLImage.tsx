'use client'
import { Suspense, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  ScrollScene,
  UseCanvas,
  styles,
  useImageAsTexture,
  type ScrollSceneChildProps,
} from '@14islands/r3f-scroll-rig'
import { SRGBColorSpace, type ShaderMaterial, type Texture } from 'three'

import { useWebGL } from './SiteCanvas'

/**
 * An <img> that turns into a mesh when there's WebGL. The DOM keeps the layout, the alt text and the loading.
 *
 * Give it a size with CSS (`aspect-ratio`): the mesh is as big as the element.
 */
export function WebGLImage({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const el = useRef<HTMLDivElement>(null!)
  const img = useRef<HTMLImageElement>(null!)
  const webgl = useWebGL()

  return (
    <div ref={el} className={className}>
      <img
        ref={img}
        src={src}
        alt={alt}
        // without it WebGL may not read the pixels
        crossOrigin="anonymous"
        // hidden while the mesh takes its place, and visible again without WebGL or smooth scroll
        className={styles.hiddenWhenSmooth}
        style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover' }}
      />
      {webgl && (
        <UseCanvas>
          <ScrollScene track={el}>
            {(props) => (
              // its own boundary: without it, one loading image hides the whole canvas
              <Suspense fallback={null}>
                <ImageMesh img={img} {...props} />
              </Suspense>
            )}
          </ScrollScene>
        </UseCanvas>
      )}
    </div>
  )
}

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
const fragmentShader = /* glsl */ `
  uniform sampler2D map;
  uniform vec2 cover;
  uniform float progress;
  varying vec2 vUv;
  void main() {
    vec2 uv = (vUv - 0.5) * cover * 0.85 + 0.5;
    uv.y += (progress - 0.5) * 0.1 * cover.y;
    gl_FragColor = texture2D(map, uv);
    #include <colorspace_fragment>
  }
`

function ImageMesh({ img, scale, scrollState }: ScrollSceneChildProps & { img: { current: HTMLImageElement } }) {
  const texture = useImageAsTexture(img) as Texture
  texture.colorSpace = SRGBColorSpace
  const material = useRef<ShaderMaterial>(null!)

  // `object-fit: cover`
  const { width, height } = texture.image as { width: number; height: number }
  const ratio = scale[0] / scale[1] / (width / height)
  const cover = ratio > 1 ? [1, 1 / ratio] : [ratio, 1]

  // Follows the scroll position, so there's always a frame when it changes. Anything that moves by itself has to ask for
  // its frames, see ModelViewer.tsx
  useFrame(() => {
    if (scrollState.inViewport) material.current.uniforms.progress.value = scrollState.progress
  })

  return (
    <mesh scale={scale as any}>
      <planeGeometry />
      <shaderMaterial
        ref={material}
        // a new shader when the texture or the size changes, so the uniforms can be a plain object
        key={`${texture.uuid} ${cover}`}
        args={[{ uniforms: { map: { value: texture }, cover: { value: cover }, progress: { value: 0 } } }]}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
      />
    </mesh>
  )
}
