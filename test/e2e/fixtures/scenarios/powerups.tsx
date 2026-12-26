// Powerups and texture helpers. Param `which`: parallax | sticky | image | srcset | twins | text
// Param `render=custom`: globalRender={false} and the app renders at priority 1 (like an EffectComposer)
import React, { Suspense, useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { UseCanvas, ScrollScene, useImageAsTexture, styles } from '@14islands/r3f-scroll-rig'
import { ParallaxScrollScene, StickyScrollScene, WebGLImage, WebGLText } from '@14islands/r3f-scroll-rig/powerups'
import { TestCanvas, BoxMesh, rig, param, num } from '../harness'
import { TestScrollbar } from './basic'

function Parallax() {
  const el = useRef<HTMLDivElement>(null!)
  return (
    <div style={{ position: 'relative', height: 3200 }}>
      <div
        ref={el}
        id="parallax"
        style={{ position: 'absolute', top: 1200, left: 300, width: 300, height: 200, outline: '1px dashed gray' }}
      >
        <UseCanvas>
          <ParallaxScrollScene track={el} speed={num('speed', 1.5)}>
            {(props: any) => <BoxMesh name="parallax" color="#ff0000" scale={props.scale} />}
          </ParallaxScrollScene>
        </UseCanvas>
      </div>
    </div>
  )
}

function Sticky() {
  const el = useRef<HTMLDivElement>(null!)
  return (
    <div style={{ paddingTop: 600, paddingBottom: 1500 }}>
      <div id="sticky-parent" style={{ position: 'relative', height: 1800, outline: '1px dotted gray' }}>
        <div
          ref={el}
          id="sticky"
          data-gl="#00ff00"
          style={{ position: 'sticky', top: 100, height: 200, width: 300, marginLeft: 200, outline: '1px dashed gray' }}
        >
          <UseCanvas>
            <StickyScrollScene track={el}>
              {(props: any) => <BoxMesh name="sticky" color="#00ff00" scale={props.scale} />}
            </StickyScrollScene>
          </UseCanvas>
        </div>
      </div>
    </div>
  )
}

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`
const fragmentShader = /* glsl */ `
  uniform sampler2D u_texture;
  uniform bool u_loaded;
  varying vec2 vUv;
  void main() {
    gl_FragColor = u_loaded ? texture2D(u_texture, vUv) : vec4(0.0);
  }`

function Image() {
  const img = useRef<HTMLImageElement>(null!)
  return (
    <div style={{ position: 'relative', height: 2000 }}>
      <img
        ref={img}
        id="image"
        src="/assets/split.png"
        crossOrigin="anonymous"
        alt=""
        style={{ position: 'absolute', top: 100, left: 100, width: 256, height: 256 }}
      />
      <UseCanvas>
        <ScrollScene track={img as any}>
          {(props: any) => (
            <Suspense fallback={null}>
              <WebGLImage
                el={img}
                scale={props.scale}
                scrollState={props.scrollState}
                vertexShader={vertexShader}
                fragmentShader={fragmentShader}
                widthSegments={1}
                heightSegments={1}
              />
            </Suspense>
          )}
        </ScrollScene>
      </UseCanvas>
    </div>
  )
}

function TexturedPlane({ img, scale }: any) {
  const texture = useImageAsTexture(img)
  useEffect(() => {
    const image = texture.image as { width: number; height: number }
    rig.values.texture = { width: image.width, height: image.height, src: img.current.currentSrc }
  }, [texture])
  return (
    <mesh scale={scale}>
      <planeGeometry />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  )
}

function Srcset() {
  const img = useRef<HTMLImageElement>(null!)
  return (
    <div style={{ position: 'relative', height: 2000 }}>
      <img
        ref={img}
        id="srcset"
        srcSet="/assets/small.png 1x, /assets/large.png 2x"
        src="/assets/large.png"
        crossOrigin="anonymous"
        alt=""
        style={{ position: 'absolute', top: 100, left: 100, width: 320, height: 160 }}
      />
      <UseCanvas>
        <ScrollScene track={img as any}>
          {(props: any) => (
            <Suspense fallback={null}>
              <TexturedPlane img={img} scale={props.scale} />
            </Suspense>
          )}
        </ScrollScene>
      </UseCanvas>
    </div>
  )
}

// the same photo twice: two <img> with identical props
function Twin() {
  const box = useRef<HTMLDivElement>(null!)
  const img = useRef<HTMLImageElement>(null!)
  return (
    <div ref={box} style={{ width: 200, height: 200 }}>
      <img ref={img} src="/assets/split.png" crossOrigin="anonymous" alt="" width={200} height={200} />
      <UseCanvas>
        <ScrollScene track={box}>
          {(props: any) => (
            <Suspense fallback={null}>
              <TexturedPlane img={img} scale={props.scale} />
            </Suspense>
          )}
        </ScrollScene>
      </UseCanvas>
    </div>
  )
}

function Twins() {
  return (
    <div style={{ display: 'flex', gap: 100, padding: 100, height: 2000 }}>
      <Twin />
      <Twin />
    </div>
  )
}

function Text() {
  const el = useRef<HTMLParagraphElement>(null!)
  return (
    <div style={{ position: 'relative', height: 2000, color: '#ff0000' }}>
      <p
        ref={el}
        id="text"
        className={styles.transparentColor}
        style={{
          position: 'absolute',
          top: 100,
          left: 100,
          width: 700,
          margin: 0,
          fontFamily: 'testfont',
          fontSize: 48,
          lineHeight: '60px',
        }}
      >
        HELLO SCROLL RIG
      </p>
      <UseCanvas>
        <ScrollScene track={el}>
          {(props: any) => (
            <WebGLText
              el={el}
              scale={props.scale}
              font="/assets/testfont.woff"
              {...({ onSync: () => rig.event('text-sync') } as any)}
            >
              HELLO SCROLL RIG
            </WebGLText>
          )}
        </ScrollScene>
      </UseCanvas>
    </div>
  )
}

// mounted with the canvas, so it subscribes before the scroll scenes: at the same priority it runs first
function CustomRender() {
  useFrame(({ gl, scene, camera }) => {
    gl.render(scene, camera)
    rig.count('custom-render')
  }, 1)
  return null
}

const demos: Record<string, () => React.ReactElement> = {
  parallax: Parallax,
  sticky: Sticky,
  image: Image,
  srcset: Srcset,
  twins: Twins,
  text: Text,
}

export default function Powerups() {
  const Demo = demos[param('which', 'parallax')]
  const custom = param('render', '') === 'custom'
  return (
    <>
      <TestCanvas globalRender={!custom}>{custom && <CustomRender />}</TestCanvas>
      <TestScrollbar />
      <Demo />
    </>
  )
}
