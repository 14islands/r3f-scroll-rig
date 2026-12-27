import { useEffect, useMemo, useState, type RefObject } from 'react'
import { useThree } from '@react-three/fiber'
import { ScrollScene, useStickyScene, type Tracker } from '@14islands/r3f-scroll-rig'
import {
  CustomBlending,
  HalfFloatType,
  Mesh,
  MeshBasicNodeMaterial,
  MinEquation,
  NoBlending,
  OneFactor,
  OrthographicCamera,
  PlaneGeometry,
  RedFormat,
  RenderTarget,
  Scene,
  type DataTexture,
  type WebGPURenderer,
} from 'three/webgpu'
import * as TSL from 'three/tsl'

import { measureSolid, REACH, type Shape } from './glyphs'

// untyped: TSL's types get in the way of code that builds shaders from pieces
const { float, texture, uv, vec2, vec4 } = TSL as Record<string, any>

/**
 * Everything on the page that's solid, as distances in px. A scene of its own, drawn into a texture that covers the grid
 * of the simulation. The rig keeps its meshes on their elements like any other mesh, and the sand collides with the
 * result.
 */
export const solidScene = new Scene()
export const solidTarget = new RenderTarget(16, 16, { type: HalfFloatType, format: RedFormat, depthBuffer: false })
const camera = new OrthographicCamera()

// far from everything, where there's no text
const nothing = new Mesh(new PlaneGeometry(), new MeshBasicNodeMaterial({ blending: NoBlending, depthTest: false }))
;(nothing.material as MeshBasicNodeMaterial).fragmentNode = vec4(REACH, 0, 0, 1)
nothing.renderOrder = -1
nothing.frustumCulled = false
solidScene.add(nothing)

type Area = { left: number; top: number; width: number; height: number }

export function renderSolids(renderer: WebGPURenderer, area: Area, screen: { width: number; height: number }) {
  const width = Math.round(area.width / 2)
  const height = Math.round(area.height / 2)
  if (solidTarget.width !== width || solidTarget.height !== height) solidTarget.setSize(width, height)
  // px from the top left corner to the rig's world: the center of the screen is 0,0 and y goes up
  camera.left = area.left - screen.width / 2
  camera.right = camera.left + area.width
  camera.top = screen.height / 2 - area.top
  camera.bottom = camera.top - area.height
  camera.near = -10
  camera.far = 10
  camera.updateProjectionMatrix()
  nothing.position.set((camera.left + camera.right) / 2, (camera.top + camera.bottom) / 2, 0)
  nothing.scale.set(area.width, area.height, 1)

  const { autoClear } = renderer
  renderer.autoClear = true
  renderer.setRenderTarget(solidTarget)
  renderer.render(solidScene, camera)
  renderer.setRenderTarget(null)
  renderer.autoClear = autoClear
}

type SolidProps = {
  track: RefObject<HTMLElement | null>
  /** resolution of the distances, per px */
  scale?: number
  /** what of the element is solid. Default: its letters */
  shape?: Shape
  /** changes when the text does */
  version?: number
}

/** Makes an element solid: sand lands on it */
export function Solid({
  track,
  tracker,
  scale = 0.5,
  shape = 'letters',
  version = 0,
}: SolidProps & { tracker?: Tracker }) {
  return (
    <ScrollScene
      track={track as RefObject<HTMLElement>}
      tracker={tracker}
      scene={solidScene as any}
      inViewportMargin="30%"
      version={version}
    >
      {(props: any) => (
        <Letters {...props} track={track} detail={scale} shape={shape} size={props.scale} version={version} />
      )}
    </ScrollScene>
  )
}

/** For text inside of a `position: sticky` element: stops where the element does */
export function StickySolid(props: SolidProps) {
  return <Solid {...props} tracker={useStickyScene(props.track as RefObject<HTMLElement>)} />
}

function Letters({ track, detail, shape, size, version }: any) {
  const invalidate = useThree((s) => s.invalidate)
  const [map, setMap] = useState<DataTexture>()

  useEffect(() => {
    let current = true
    document.fonts.ready.then(() => {
      if (!current || !track.current) return
      setMap(measureSolid(track.current, detail, shape))
      invalidate()
    })
    return () => {
      current = false
    }
  }, [track, detail, shape, size, version])
  useEffect(() => () => map?.dispose(), [map])

  const material = useMemo(() => {
    if (!map) return
    const material = new MeshBasicNodeMaterial({ depthTest: false, transparent: true })
    const at = uv()
    material.fragmentNode = vec4(texture(map, vec2(at.x, float(1).sub(at.y))).r, 0, 0, 1)
    // elements can overlap: the nearest one counts
    material.blending = CustomBlending
    material.blendEquation = MinEquation
    material.blendSrc = material.blendDst = OneFactor
    return material
  }, [map])
  useEffect(() => () => material?.dispose(), [material])

  if (!material) return null
  return (
    <mesh scale={[size[0] + REACH * 2, size[1] + REACH * 2, 1]} material={material}>
      <planeGeometry />
    </mesh>
  )
}
