import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  InstancedBufferAttribute,
  Mesh,
  MeshBasicNodeMaterial,
  NoBlending,
  PlaneGeometry,
  type Texture,
} from 'three/webgpu'
import * as TSL from 'three/tsl'

import { Simulation } from './simulation'

// untyped: TSL's types get in the way of code that builds shaders from pieces
const {
  abs,
  clamp,
  dot,
  exp,
  float,
  Fn,
  hash,
  If,
  instancedArray,
  instanceIndex,
  length,
  max,
  mix,
  normalize,
  packUnorm4x8,
  pow,
  select,
  sin,
  smoothstep,
  sRGBTransferEOTF,
  sRGBTransferOETF,
  texture,
  uint,
  unpackUnorm4x8,
  uv,
  varying,
  vec2,
  vec3,
  vec4,
  vertexIndex,
} = TSL as Record<string, any>

type Node = any

const MAX_SIZE = 16 // px

export function createSandMeshes(simulation: Simulation, solids: Texture) {
  const u = simulation.uniforms as Record<string, Node>
  const flat = { transparent: true, depthTest: false, depthWrite: false }

  // -- Paint: how every grain looks in this frame. Once per grain, a vertex shader would do it for each corner ----------
  const quads: Node = instancedArray(simulation.count, 'vec4') // middle, half of the long side
  const tints: Node = instancedArray(simulation.count, 'uint') // color, half of the short side

  const paint = Fn(() => {
    const info = simulation.info.element(instanceIndex).toVar()
    const body = simulation.body.element(instanceIndex).toVar()
    const age = simulation.extra.element(instanceIndex).w.toVar()
    const position = body.xy
    const velocity = body.zw
    const random = (n: number): Node => hash(instanceIndex.mul(16).add(uint(n)))

    If(info.w.equal(uint(Simulation.PARKED)), () => {
      quads.element(instanceIndex).assign(vec4(-1e5, -1e5, 0, 0))
    }).Else(() => {
      const held = info.w.equal(uint(Simulation.HELD)).toVar()
      // 0 in its place in a finished photo, 1 for sand
      const loose = float(1).toVar()
      const spacing = u.spacing.toVar()
      If(held, () => {
        const home = simulation.placeOf(info.x, info.y)
        loose.assign(max(smoothstep(0.2, 1.1, age).oneMinus(), smoothstep(0.6, 9, length(position.sub(home)))))
        spacing.assign(simulation.frameRect(info.y).z.div(simulation.frameLattice(info.y).x))
      })

      // light from the top left, on the slopes of the density
      const at = simulation.shadeUV(position).toVar()
      const density = (dx: number, dy: number): Node =>
        texture(simulation.density, at.add(vec2(dx / 640, dy / 512))).level(0).r
      const slope = vec2(density(1.5, 0).sub(density(-1.5, 0)), density(0, 1.5).sub(density(0, -1.5)))
      // density falls towards the light: a lit side
      const relief = clamp(
        dot(slope, normalize(vec2(-0.45, -0.9)))
          .negate()
          .mul(0.55),
        -0.42,
        0.5
      )
      const shade = float(0.94).add(relief).add(random(1).sub(0.5).mul(0.34))

      // a few grains are mica. They flash when the light, the pointer, passes by at the right angle
      const mica = smoothstep(0.985, 1, random(2))
      const beam = position.sub(u.pointer.xy)
      const angle = random(3).mul(40).add(beam.x.mul(0.021)).add(beam.y.mul(0.017)).add(velocity.y.mul(0.004))
      const near = exp(dot(beam, beam).div(-90000)).mul(0.9).add(0.25)
      const glint = mica
        .mul(pow(max(sin(angle), 0), 18))
        .mul(near)
        .mul(0.9)

      const dyed = sRGBTransferEOTF(simulation.colorOf(info, age))
      // loose sand lies in the sun: brighter and more colorful than the photo it came from, and not as black as the text
      const bright = pow(dyed, vec3(0.74)).add(0.012)
      const sunny = max(mix(vec3(dot(bright, vec3(0.2126, 0.7152, 0.0722))), bright, 1.45), 0)
      const lit = mix(dyed, sunny.mul(shade), loose).add(glint)

      // places in a photo touch each other, loose grains have different sizes
      const size = spacing.mul(mix(float(1.14), random(4).mul(0.75).add(0.85), loose)).mul(0.5)
      // fast grains are streaks, like on film
      const speed = length(velocity)
      const along = select(speed.greaterThan(40), velocity.div(max(speed, 1)), vec2(1, 0))
      const streak = select(held, float(0), speed.mul(0.00275))
      quads.element(instanceIndex).assign(vec4(position, along.mul(size.add(streak))))
      tints.element(instanceIndex).assign(packUnorm4x8(vec4(sRGBTransferOETF(clamp(lit, 0, 1)), size.div(MAX_SIZE))))
    })
  })().compute(simulation.count, [64])

  // -- Grains: one draw call. Four vertices for each, without instancing: that's slow for something this small ---------
  const grain = vertexIndex.shiftRight(uint(2))
  const corner = vec2(float(vertexIndex.bitAnd(uint(1))), float(vertexIndex.shiftRight(uint(1)).bitAnd(uint(1))))
    .mul(2)
    .sub(1)
  // the page's y points down, which mirrors the quads
  // "transparent" only for the order: three draws opaque objects first, and the shadow would be on top
  const material = new MeshBasicNodeMaterial({ ...flat, blending: NoBlending, side: DoubleSide, toneMapped: false })
  const quad: Node = quads.element(grain).toVar()
  const tint: Node = unpackUnorm4x8(tints.element(grain)).toVar()
  const along = quad.zw
  const across = normalize(vec2(along.y.negate(), along.x)).mul(tint.w.mul(MAX_SIZE))
  const pixel = quad.xy.add(along.mul(corner.x)).add(across.mul(corner.y))
  material.positionNode = vec3(pixel.x.sub(u.screen.x.mul(0.5)), u.screen.y.mul(0.5).sub(pixel.y), 0)
  material.colorNode = varying(sRGBTransferEOTF(tint.rgb))

  const index = new Uint32Array(simulation.count * 6)
  for (let i = 0; i < simulation.count; i++)
    index.set(
      [0, 1, 2, 2, 1, 3].map((n) => i * 4 + n),
      i * 6
    )
  const geometry = new BufferGeometry()
  // not used, the vertex shader reads the storage buffers. three asks for it, and one per instance is enough
  geometry.setAttribute('position', new InstancedBufferAttribute(new Float32Array(3), 3))
  geometry.setIndex(new BufferAttribute(index, 1))
  const grains = new Mesh(geometry, material)
  grains.frustumCulled = false
  grains.renderOrder = 2

  // -- The shadow of all the sand on the page -------------------------------------------------------------------------
  const pixelAt = u.origin.add(vec2(uv().x, float(1).sub(uv().y)).mul(u.grid).mul(u.cell))
  const covered = (map: Texture, dx: number, dy: number): Node =>
    texture(map, simulation.shadeUV(pixelAt.sub(vec2(dx, dy)))).r as Node
  const shadowMaterial = new MeshBasicNodeMaterial(flat)
  const soft = smoothstep(0, 1.1, covered(simulation.shadow, 9, 20)).mul(0.3)
  const contact = smoothstep(0, 0.9, covered(simulation.density, 2, 5)).mul(0.16)
  shadowMaterial.colorNode = vec4(vec3(0.03, 0.035, 0.045), soft.add(contact))
  const shadow = new Mesh(new PlaneGeometry(), shadowMaterial)
  shadow.frustumCulled = false
  shadow.renderOrder = 1

  // -- What the sand collides with ------------------------------------------------------------------------------------
  const xrayMaterial = new MeshBasicNodeMaterial(flat)
  const distance = texture(solids, vec2(uv().x, float(1).sub(uv().y))).r as Node
  const rings = smoothstep(0.5, 0.62, abs(distance.div(7).fract().sub(0.5)).mul(2).oneMinus().mul(1.6)).oneMinus()
  const inside = smoothstep(-0.6, 0.6, distance).oneMinus()
  const fade = smoothstep(6, 28, abs(distance)).oneMinus()
  xrayMaterial.colorNode = vec4(
    mix(vec3(0.0, 0.16, 1), vec3(1, 0.12, 0.02), inside),
    max(inside.mul(0.85), rings.mul(fade).mul(0.8))
  )
  const xray = new Mesh(new PlaneGeometry(), xrayMaterial)
  xray.frustumCulled = false
  xray.renderOrder = 3

  return {
    grains,
    shadow,
    xray,
    /** Run this after the simulation, before drawing */
    paint,
    dispose() {
      paint.dispose()
      for (const mesh of [grains, shadow, xray]) {
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
    },
  }
}
