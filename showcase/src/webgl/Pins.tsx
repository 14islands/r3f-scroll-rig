import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import { useScrollRig } from '@14islands/r3f-scroll-rig'
import {
  Color,
  CylinderGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  MathUtils,
  ShaderMaterial,
  TextureLoader,
  Vector2,
  type Group,
  type Texture,
} from 'three'

import { invalidate } from '../canvas/invalidate'
import { palette, stage as page } from '../canvas/stage'
import { small, type ImageId } from '../data/images'
import { isTouch } from '../hooks/device'
import { boxIn, type StageSceneProps } from './StageScene'

/** The print at the start and the one at the end */
export const PRINTS: [ImageId, ImageId] = ['axel-towers', 'vase-grey']
export const GRID = isTouch ? { x: 64, y: 48 } : { x: 128, y: 96 }
export const PIN_COUNT = GRID.x * GRID.y

/** One cylinder, 1 wide and 1 high, standing on z = 0. The instances only carry the number of their cell. */
function pins() {
  const sides = isTouch ? 8 : 10
  const pin = new CylinderGeometry(0.5, 0.5, 1, sides, 1, false)
  pin.rotateX(Math.PI / 2)
  pin.translate(0, 0, 0.5)
  const geometry = new InstancedBufferGeometry()
  geometry.setAttribute('position', pin.getAttribute('position'))
  geometry.setAttribute('normal', pin.getAttribute('normal'))
  // the bottom is last in the index, and nobody will see it
  geometry.setIndex(Array.from(pin.getIndex()!.array).slice(0, sides * 9))
  const cell = new Float32Array(PIN_COUNT * 2)
  for (let i = 0; i < PIN_COUNT; i++) cell.set([i % GRID.x, Math.floor(i / GRID.x)], i * 2)
  geometry.setAttribute('aCell', new InstancedBufferAttribute(cell, 2))
  geometry.instanceCount = PIN_COUNT
  return geometry
}

class PinMaterial extends ShaderMaterial {
  constructor() {
    super({
      uniforms: {
        uA: { value: null as Texture | null },
        uB: { value: null as Texture | null },
        uImageA: { value: 1 }, // width / height
        uImageB: { value: 1 },
        uGrid: { value: new Vector2(GRID.x, GRID.y) },
        uMix: { value: 0 }, // 0 first print, 1 second: runs across the field as a wave
        uRise: { value: 0 }, // 0 a flat print, 1 a landscape
        uPointer: { value: new Vector2(9, 9) },
        uPress: { value: 0 },
        uOpacity: { value: 1 },
        uPaper: { value: new Color().copy(palette.paper) },
        uAccent: { value: new Color().copy(palette.accent) },
      },
      vertexShader: /* glsl */ `
        attribute vec2 aCell;
        uniform sampler2D uA;
        uniform sampler2D uB;
        uniform float uImageA;
        uniform float uImageB;
        uniform vec2 uGrid;
        uniform float uMix;
        uniform float uRise;
        uniform vec2 uPointer;
        uniform float uPress;
        varying float vTone;
        varying float vHeight;
        varying float vPressed;
        varying float vWave;
        varying vec3 vN;

        float tone(sampler2D map, float image, vec2 uv) {
          float s = uGrid.x / uGrid.y;
          vec2 k = s > image ? vec2(1.0, image / s) : vec2(s / image, 1.0);
          vec3 c = textureLod(map, (uv - 0.5) * k + 0.5, 2.0).rgb;
          return dot(c, vec3(0.2126, 0.7152, 0.0722));
        }

        void main() {
          vec2 uv = (aCell + 0.5) / uGrid;
          float m = smoothstep(0.0, 1.0, clamp(uMix * 1.6 - uv.x * 0.6, 0.0, 1.0));
          float t = mix(tone(uA, uImageA, uv), tone(uB, uImageB, uv), m);
          t = smoothstep(0.02, 0.92, t);
          float size = 1.0 / uGrid.y;                      // one cell, the field is 1 high
          float radius = size * mix(0.1, 1.02, sqrt(t));   // a halftone dot: its area is the tone

          // a finger pressed into the pins
          float d = distance((uv - 0.5) * vec2(uGrid.x / uGrid.y, 1.0), uPointer);
          float pressed = uPress * (1.0 - smoothstep(0.02, 0.17, d));
          float wave = sin(m * 3.14159265);
          float height = 0.004 + uRise * (t * 0.26 + wave * 0.12) * (1.0 - pressed * 0.9);

          vec3 p = vec3(position.xy * radius, position.z * height);
          p.xy += (uv - 0.5) * vec2(uGrid.x / uGrid.y, 1.0);
          vTone = t;
          vHeight = position.z * height;
          vPressed = pressed;
          vWave = wave;
          vN = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uPaper;
        uniform vec3 uAccent;
        uniform float uRise;
        uniform float uOpacity;
        varying float vTone;
        varying float vHeight;
        varying float vPressed;
        varying float vWave;
        varying vec3 vN;
        void main() {
          vec3 col = mix(uPaper, uAccent, max(vPressed, smoothstep(0.35, 0.95, vWave)));
          // the print is one ink. In the light the tops stay bright and the sides fall off towards the ground
          float light = 0.32 + 0.68 * clamp(dot(vN, normalize(vec3(-0.35, 0.75, 0.6))), 0.0, 1.0);
          float ground = 0.16 + 0.84 * smoothstep(0.0, 0.16, vHeight);
          col *= mix(1.0, light * ground * (0.7 + 0.3 * vTone), smoothstep(0.0, 0.25, uRise));
          gl_FragColor = vec4(col, uOpacity);
          #include <colorspace_fragment>
        }`,
      transparent: true,
    })
  }
}

const ease = MathUtils.smootherstep

/** Thousands of pins in one draw call. From above they're the dots of a halftone print, from the side a landscape. */
export function Pins({
  stage,
  root,
  width,
  height,
  frame,
}: StageSceneProps & { frame: RefObject<HTMLElement | null> }) {
  const { scaleMultiplier: unit } = useScrollRig()
  const [a, b] = useLoader(TextureLoader, PRINTS.map(small))
  const geometry = useMemo(pins, [])
  const material = useMemo(() => new PinMaterial(), [])
  const u = material.uniforms
  const tilt = useRef<Group>(null!)
  const spin = useRef<Group>(null!)
  const box = useRef({ x: 0, y: 0, width: 1, height: 1 }).current
  const press = useRef({ target: 0, x: 0, y: 0 }).current

  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material]
  )
  useLayoutEffect(() => {
    u.uA.value = a
    u.uB.value = b
    u.uImageA.value = (a.image as HTMLImageElement).width / (a.image as HTMLImageElement).height
    u.uImageB.value = (b.image as HTMLImageElement).width / (b.image as HTMLImageElement).height
    if (!frame.current || !root.current) return
    const r = boxIn(frame.current, root.current)
    Object.assign(box, { x: r.x * unit, y: r.y * unit, width: r.width * unit, height: r.height * unit })
    invalidate()
  }, [width, height, unit, a, b])

  useFrame((state, delta) => {
    const p = stage.p
    const rise = ease(p, 0.08, 0.32) - ease(p, 0.72, 0.94)
    u.uRise.value = rise
    u.uMix.value = ease(p, 0.38, 0.72)
    u.uOpacity.value = page.pageOpacity
    const dt = Math.min(delta, 1 / 30)
    u.uPress.value = MathUtils.damp(u.uPress.value, press.target * rise, 6, dt)
    u.uPointer.value.x = MathUtils.damp(u.uPointer.value.x, press.x, 9, dt)
    u.uPointer.value.y = MathUtils.damp(u.uPointer.value.y, press.y, 9, dt)
    if (Math.abs(u.uPress.value - press.target * rise) > 0.004) state.invalidate()
    if (press.target && Math.hypot(u.uPointer.value.x - press.x, u.uPointer.value.y - press.y) > 0.002)
      state.invalidate()

    // from the frame on the page to the middle of the screen, as large as fits, and back
    const fit = Math.min((width * 0.74) / (GRID.x / GRID.y), height * 0.84)
    tilt.current.position.set(box.x * (1 - rise), box.y * (1 - rise) - height * 0.03 * rise, 0)
    tilt.current.scale.setScalar(MathUtils.lerp(Math.min(box.height, (box.width * GRID.y) / GRID.x), fit, rise))
    tilt.current.rotation.x = -rise * 0.98
    spin.current.rotation.z = rise * MathUtils.lerp(-0.62, 0.5, MathUtils.clamp((p - 0.1) / 0.8, 0, 1))
  })

  return (
    <group ref={tilt}>
      <group ref={spin}>
        <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={1} />
        {/* what the pointer hits: a plane through the pins. Not drawn, but raycast */}
        <mesh
          visible={false}
          position-z={0.1}
          scale={[GRID.x / GRID.y, 1, 1]}
          onPointerMove={(e) => {
            press.target = 1
            press.x = ((e.uv?.x ?? 0.5) - 0.5) * (GRID.x / GRID.y)
            press.y = (e.uv?.y ?? 0.5) - 0.5
            invalidate()
          }}
          onPointerOut={() => {
            press.target = 0
            invalidate()
          }}
        >
          <planeGeometry />
        </mesh>
      </group>
    </group>
  )
}
