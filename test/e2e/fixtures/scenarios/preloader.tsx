// Asset preloader: <PreloadAssets> with a manifest, meshes that read the assets in different ways.
//
// URL params:
//   assets=<json>     manifest for <PreloadAssets>: string URLs or { url, group, size, type }
//   late=<json>       a second manifest, mounted `lateAt` ms after the first
//   lateAt=ms         default 300
//   meshes=<json>     [{ id, kind, url?, color }], one tracked element each, in a row from the top left. kind:
//                       plain       solid color plane, needs no asset
//                       asset       useAsset(url) texture, mesh rendered once it's there
//                       gltf        useAsset(url) glTF scene
//                       useTexture  drei useTexture(url), own Suspense boundary
//                       useLoader   useLoader(TextureLoader, url), own Suspense boundary
//                       useKTX2     drei useKTX2(url, '/basis/'), own Suspense boundary
//                       useGLTF     drei useGLTF(url), own Suspense boundary
//                       useTextureArray  drei useTexture([urls]), draws the first, own Suspense boundary
//                       assetArray  useAsset([urls]), draws the first
//                       uniformArray  useAsset(url), passed to a shader in an array uniform
//                       hidden      invisible until the showHidden control, with its own shader
//   hooks=now|ready   when the Suspense-based meshes mount: with the preloader (default) or after `ready`
//   warmup=0          <PreloadAssets warmup={false}>
//   bare=<url>        useTexture(url) in the canvas without its own Suspense boundary
//   record            recordAssets() before the first render. rig.values.report() is assetReport()
//   throwIn=<url>     that asset's `configure` throws
//   configureAniso=<url>  that asset's `configure` sets anisotropy from the renderer
//   deferredManual    <PreloadAssets deferred="manual">, rig.values.loadDeferred() starts the group
// rig.log events:
//   state    { ready, progress, loaded, total, errors } on every store change
//   ready    when usePreloader().ready turns true; onReady and assetsReady() log their own events
//   upload   { w, h, inFrame } for every texture upload call (texImage2D / texStorage2D / texSubImage2D)
//   draw     { id } the first time a mesh is drawn
//   compileAsync  renderer.compileAsync() calls (three r158+)
import React, { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { addEffect, addAfterEffect, useLoader, useThree, invalidate } from '@react-three/fiber'
import { useTexture, useKTX2, useGLTF } from '@react-three/drei'
import { TextureLoader } from 'three'
import type { Texture, Mesh, Object3D } from 'three'
import { KTX2Loader, GLTFLoader } from 'three-stdlib'
import {
  UseCanvas,
  ScrollScene,
  PreloadAssets,
  usePreloader,
  useAsset,
  assetsReady,
  recordAssets,
  assetReport,
  loadDeferred,
  compileScene,
} from '@14islands/r3f-scroll-rig'
import { TestCanvas, BoxMesh, rig, param, num, bool, useControl } from '../harness'
import { TestScrollbar } from './basic'

type MeshSpec = { id: string; kind: string; url?: any; color: string }

const json = (name: string, fallback: any) => (param(name) ? JSON.parse(param(name)) : fallback)

// ---------------------------------------------------------------------------
// Instrumentation

let inFrame = false
addEffect(() => {
  inFrame = true
})
addAfterEffect(() => {
  inFrame = false
})

function UploadProbe() {
  const gl = useThree((s) => s.gl)
  useLayoutEffect(() => {
    const ctx = gl.getContext() as any
    const wrap = (name: string, size: (args: any[]) => [number, number]) => {
      const original = ctx[name]
      if (!original) return () => {}
      ctx[name] = function (...args: any[]) {
        const [w, h] = size(args)
        rig.event('upload', { fn: name, w, h, inFrame })
        return original.apply(this, args)
      }
      return () => (ctx[name] = original)
    }
    const fromSource = (args: any[], at: number) => [args[at]?.width, args[at]?.height] as [number, number]
    const restore = [
      wrap('texImage2D', (a) => (a.length === 6 ? fromSource(a, 5) : [a[3], a[4]])),
      wrap('texSubImage2D', (a) => (a.length === 7 ? fromSource(a, 6) : [a[4], a[5]])),
      wrap('texStorage2D', (a) => [a[3], a[4]]),
    ]
    // shader programs: linked inside a frame means a compile stall in that frame
    const link = ctx.linkProgram
    ctx.linkProgram = function (...args: any[]) {
      rig.event('link', { inFrame })
      return link.apply(this, args)
    }
    restore.push(() => (ctx.linkProgram = link))
    // three r158+: log the async shader compile the preloader runs for glTF scenes
    const compileAsync = (gl as any).compileAsync
    if (compileAsync) {
      ;(gl as any).compileAsync = function (...args: any[]) {
        rig.event('compileAsync', { name: args[0]?.name, withScene: !!args[2] })
        return compileAsync.apply(this, args)
      }
      restore.push(() => ((gl as any).compileAsync = compileAsync))
    }
    return () => restore.forEach((fn) => fn())
  }, [gl])
  return null
}

function useDrawLog(id: string) {
  return (obj: Object3D | null) => {
    if (!obj) return
    let logged = false
    obj.traverse((child) => {
      child.onBeforeRender = () => {
        if (logged) return
        logged = true
        rig.event('draw', { id })
      }
    })
  }
}

function StoreLog() {
  useLayoutEffect(() => {
    const log = (s: ReturnType<typeof usePreloader.getState>) => {
      const { ready, progress, loaded, total, errors, deferred } = s
      rig.event('state', { ready, progress, loaded, total, errors, deferred })
    }
    log(usePreloader.getState())
    let wasReady = usePreloader.getState().ready
    const unsubscribe = usePreloader.subscribe((s) => {
      log(s)
      if (s.ready && !wasReady) rig.event('ready')
      wasReady = s.ready
    })
    assetsReady().then(() => rig.event('ready-promise'))
    rig.values.asset = (key: string) => usePreloader.getState().assets[key]?.data
    rig.values.preloader = () => {
      const { assets, ...rest } = usePreloader.getState()
      return {
        ...rest,
        assets: Object.fromEntries(Object.entries(assets).map(([url, { data, ...a }]) => [url, a])),
      }
    }
    return unsubscribe
  }, [])
  return null
}

// ---------------------------------------------------------------------------
// Meshes

function Plane({ id, map, scale }: { id: string; map: Texture; scale: any }) {
  const ref = useRef<Mesh>(null!)
  const draw = useDrawLog(id)
  useLayoutEffect(() => {
    rig.objects[id] = ref.current
    draw(ref.current)
  }, [])
  return (
    <mesh ref={ref} scale={scale}>
      <planeGeometry />
      <meshBasicMaterial map={map} toneMapped={false} />
    </mesh>
  )
}

function Scene({ id, object, scale }: { id: string; object: Object3D; scale: any }) {
  const draw = useDrawLog(id)
  const [clone] = useState(() => object.clone())
  useLayoutEffect(() => draw(clone), [clone])
  return <primitive object={clone} scale={scale} />
}

function AssetPlane({ id, url, scale }: any) {
  const texture = useAsset<Texture>(url)
  return texture ? <Plane id={id} map={texture} scale={scale} /> : null
}

function AssetScene({ id, url, scale }: any) {
  const gltf = useAsset<{ scene: Object3D }>(url)
  return gltf ? <Scene id={id} object={gltf.scene} scale={scale} /> : null
}

// the texture reaches the shader through an array uniform, like `uniform sampler2D uTextures[2]`
function UniformArrayPlane({ id, url, scale }: any) {
  const texture = useAsset<Texture>(url)
  const ref = useRef<Mesh>(null!)
  const draw = useDrawLog(id)
  useLayoutEffect(() => {
    if (ref.current) draw(ref.current)
  }, [texture])
  if (!texture) return null
  return (
    <mesh ref={ref} scale={scale}>
      <planeGeometry />
      <shaderMaterial
        uniforms={{ uTextures: { value: [texture, texture] } }}
        vertexShader="varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }"
        fragmentShader="uniform sampler2D uTextures[2]; varying vec2 vUv; void main() { gl_FragColor = texture2D(uTextures[0], vUv); }"
      />
    </mesh>
  )
}

// hidden until the `showHidden` control, with a shader no other mesh uses
function HiddenPlane({ id, scale }: any) {
  const show = useControl('showHidden', false)
  const ref = useRef<Mesh>(null!)
  useLayoutEffect(() => {
    rig.objects[id] = ref.current
  }, [])
  useEffect(() => invalidate(), [show])
  return (
    <mesh ref={ref} scale={scale} visible={show}>
      <planeGeometry />
      <shaderMaterial
        vertexShader="void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }"
        fragmentShader="void main() { gl_FragColor = vec4(1.0, 0.0, 1.0, 1.0); }"
      />
    </mesh>
  )
}

function AssetArrayPlane({ id, url, scale }: any) {
  const textures = useAsset<Texture[]>(url)
  return textures ? <Plane id={id} map={textures[0]} scale={scale} /> : null
}
const UseTextureArray = ({ id, url, scale }: any) => (
  <Plane id={id} map={(useTexture(url) as Texture[])[0]} scale={scale} />
)

const UseTexture = ({ id, url, scale }: any) => <Plane id={id} map={useTexture(url) as Texture} scale={scale} />
const UseLoader = ({ id, url, scale }: any) => (
  <Plane id={id} map={useLoader(TextureLoader, url) as Texture} scale={scale} />
)
const UseKTX2 = ({ id, url, scale }: any) => <Plane id={id} map={useKTX2(url, '/basis/') as Texture} scale={scale} />
const UseGLTF = ({ id, url, scale }: any) => <Scene id={id} object={(useGLTF(url) as any).scene} scale={scale} />

const suspending: Record<string, any> = {
  useTexture: UseTexture,
  useLoader: UseLoader,
  useKTX2: UseKTX2,
  useGLTF: UseGLTF,
  useTextureArray: UseTextureArray,
}

function MeshFor({ spec, scale }: { spec: MeshSpec; scale: any }) {
  const ready = usePreloader((s) => s.ready)
  const { id, kind, url, color } = spec
  if (kind === 'plain') return <BoxMesh name={id} color={color} scale={scale} />
  if (kind === 'asset') return <AssetPlane id={id} url={url} scale={scale} />
  if (kind === 'gltf') return <AssetScene id={id} url={url} scale={scale} />
  if (kind === 'assetArray') return <AssetArrayPlane id={id} url={url} scale={scale} />
  if (kind === 'hidden') return <HiddenPlane id={id} scale={scale} />
  if (kind === 'uniformArray') return <UniformArrayPlane id={id} url={url} scale={scale} />
  const Hook = suspending[kind]
  if (!Hook) throw new Error(`Unknown mesh kind ${kind}`)
  if (param('hooks', 'now') === 'ready' && !ready) return null
  return (
    <Suspense fallback={null}>
      <Hook id={id} url={url} scale={scale} />
    </Suspense>
  )
}

function Tracked({ spec, index }: { spec: MeshSpec; index: number }) {
  const el = useRef<HTMLDivElement>(null!)
  return (
    <div
      ref={el}
      id={spec.id}
      data-gl={spec.color}
      style={{
        position: 'absolute',
        top: 80 + Math.floor(index / 4) * 220,
        left: 40 + (index % 4) * 300,
        width: 240,
        height: 160,
        outline: '1px dashed gray',
      }}
    >
      <UseCanvas>
        <ScrollScene track={el}>{(props: any) => <MeshFor spec={spec} scale={props.scale} />}</ScrollScene>
      </UseCanvas>
    </div>
  )
}

// ---------------------------------------------------------------------------

function Late() {
  const [show, setShow] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setShow(true), num('lateAt', 300))
    return () => clearTimeout(t)
  }, [])
  return show ? <Preload assets={json('late', [])} /> : null
}

// ?configureAniso=<url>: that asset's `configure` sets the anisotropy from the renderer
// ?throwIn=<url>: that asset's `configure` throws
const withThrow = (assets: any[]) =>
  assets.map((a) =>
    a === param('configureAniso')
      ? {
          url: a,
          configure: (texture: Texture, gl: any) => {
            texture.anisotropy = gl.capabilities.getMaxAnisotropy()
            rig.event('configure', { hasRenderer: !!gl?.capabilities, anisotropy: texture.anisotropy })
          },
        }
      : a === param('throwIn')
        ? {
            url: a,
            configure: () => {
              throw new Error('configure failed')
            },
          }
        : a
  )

function Preload({ assets }: { assets: any[] }) {
  return (
    <PreloadAssets
      assets={withThrow(assets)}
      loaders={{ ktx2: KTX2Loader, gltf: GLTFLoader }}
      transcoderPath="/basis/"
      warmup={bool('warmup', true)}
      deferred={bool('deferredManual') ? 'manual' : 'auto'}
      onReady={() => rig.event('onReady')}
    />
  )
}

// useTexture with no Suspense boundary of its own: R3F's Canvas boundary catches it and holds back the whole canvas
function BareSuspend({ url }: { url: string }) {
  useTexture(url)
  return null
}

export default function PreloaderScenario() {
  // before anything renders, like an app would call it at the top of its entry file
  if (bool('record')) {
    recordAssets()
    rig.values.report = assetReport
  }
  rig.values.loadDeferred = loadDeferred
  rig.values.compileScene = compileScene
  const meshes: MeshSpec[] = json('meshes', [])
  return (
    <>
      {/* outside the canvas: keeps logging while the canvas content is suspended */}
      <StoreLog />
      <TestCanvas>
        <UploadProbe />
        <Preload assets={json('assets', [])} />
        {param('late') && <Late />}
        {param('bare') && <BareSuspend url={param('bare')} />}
      </TestCanvas>
      <TestScrollbar />
      <div style={{ position: 'relative', height: 3000 }}>
        {meshes.map((spec, i) => (
          <Tracked key={spec.id} spec={spec} index={i} />
        ))}
      </div>
    </>
  )
}
