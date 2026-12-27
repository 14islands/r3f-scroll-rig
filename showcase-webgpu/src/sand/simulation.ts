import {
  StorageTexture,
  HalfFloatType,
  LinearFilter,
  Vector2,
  Vector4,
  type Texture,
  type WebGPURenderer,
} from 'three/webgpu'
import * as TSL from 'three/tsl'

// untyped: TSL's types get in the way of code that builds shaders from pieces
const {
  atomicAdd,
  atomicAnd,
  atomicLoad,
  atomicOr,
  atomicStore,
  atomicSub,
  Break,
  clamp,
  countLeadingZeros,
  countTrailingZeros,
  dot,
  exp,
  float,
  floor,
  Fn,
  hash,
  If,
  instancedArray,
  instanceIndex,
  int,
  length,
  Loop,
  max,
  min,
  mix,
  packUnorm4x8,
  select,
  sin,
  smoothstep,
  sqrt,
  texture,
  textureLoad,
  textureStore,
  uint,
  uniform,
  uniformArray,
  unpackUnorm4x8,
  uvec2,
  uvec4,
  vec2,
  vec4,
} = TSL as Record<string, any>

/**
 * The sand. Positions are in CSS pixels from the top left corner of the window, y down: the same numbers as
 * getBoundingClientRect() and the rig's trackers.
 *
 * A grain is in one of three states:
 *
 * - PARKED  off screen, waiting to be poured in
 * - LOOSE   simulated: a 2D material point method (MLS-MPM) with pressure, and shear stress up to a friction limit. That
 *           limit is what makes a pile keep its slope, where a fluid would level out
 * - HELD    owns one place in the lattice of a photo, and takes the color of that place
 *
 * The photos are filled like an hourglass. Every column of a lattice has a bitmask of taken places. A grain that lands on
 * the sand in its photo takes the lowest free place of the column with an atomic OR, or rolls to a lower column next to
 * it. There are exactly as many grains as places, so a photo is always complete in the end.
 */

const PARKED = 0
const LOOSE = 1
const HELD = 2

export const MODE = { flow: 0, photo: 1, box: 2 } as const

export const MAX_FRAMES = 24
const MAX_CELLS = 81920 // of the MPM grid
const SHADE = [640, 512] as const // density texture for light and shadow, twice as fine as the grid
const FIXED = 65536 // the grid is written with integer atomics

type Node = any

/** One <img> on the page, as the simulation sees it */
export type Frame = {
  cols: number
  rows: number
  words: number // 32 bit words per column of the bitmask
  slotBase: number
  maskBase: number
  columnBase: number
  station: number
}

export type SimulationSize = { slots: number; masks: number; columns: number }

export class Simulation {
  readonly uniforms = {
    screen: uniform(new Vector2(1, 1)),
    origin: uniform(new Vector2()), // top left corner of the grid
    grid: uniform(new Vector2(1, 1)), // cells
    cell: uniform(8), // px
    spacing: uniform(1.5), // px between grains
    step: uniform(1 / 60), // seconds per frame
    dt: uniform(1 / 300), // seconds per substep
    time: uniform(0),
    tick: uniform(0, 'uint'),
    shift: uniform(0), // px scrolled since the last frame
    grip: uniform(1), // 1: loose sand scrolls with the page. 0: it stays on screen (pinned)
    gravity: uniform(new Vector2(0, 1500)),
    down: uniform(1), // 1: sand falls down the page, -1: up
    openTop: uniform(1),
    openBottom: uniform(0),
    mode: uniform(MODE.flow, 'uint'),
    station: uniform(-1), // the one that's being filled
    first: uniform(0, 'uint'), // its frames
    last: uniform(0, 'uint'),
    frames: uniform(0, 'uint'), // of all stations
    slots: uniform(0, 'uint'), // places in all of them
    since: uniform(0), // seconds since the station changed
    quota: uniform(0), // share of the grains that may be poured in
    pointer: uniform(new Vector4(-9999, -9999, 0, 0)), // position and speed
  }

  // per frame: position and size | cols, rows, slotBase, station | words, maskBase, columnBase, slots
  private readonly frameData = Array.from({ length: MAX_FRAMES * 3 }, () => new Vector4(0, 0, 0, -2))
  private readonly frameNodes: Node = uniformArray(this.frameData, 'vec4')

  // storage
  readonly body: Node // position, velocity
  readonly info: Node // place in the photos, frame, dye, state
  readonly extra: Node // shear stress (2), density, seconds in this state
  private readonly affine: Node // velocity gradient
  private readonly momentum: Node = instancedArray(MAX_CELLS * 3, 'int').toAtomic()
  private readonly field: Node = instancedArray(MAX_CELLS, 'vec4') // velocity, mass, distance to the nearest solid
  private readonly splats: Node = instancedArray(SHADE[0] * SHADE[1], 'uint').toAtomic()
  private readonly counters: Node = instancedArray(4, 'uint').toAtomic()
  readonly photo: Node // color of every place in every photo
  private readonly mask: Node // taken places
  private readonly filled: Node // taken places per column

  /** r: density of the sand, for light on the grains. The blurred one is for shadows */
  readonly density = shadeTexture()
  readonly shadow = shadeTexture()
  private readonly blurX = shadeTexture()

  private readonly kernels: Record<string, Node>
  private readonly passes = new Map<number, Node[]>()
  private shadePasses: Node[]

  constructor(
    readonly count: number,
    /** every Nth grain carries mass to the grid, the others only follow it. The grid is the expensive half */
    readonly carrierStride: number,
    size: SimulationSize,
    solids: Texture // distance to the page's text in px, drawn by the rig. Covers the grid
  ) {
    this.body = instancedArray(count, 'vec4')
    this.info = instancedArray(count, 'uvec4')
    this.extra = instancedArray(count, 'vec4')
    this.affine = instancedArray(count, 'vec4')
    this.photo = instancedArray(size.slots, 'uint')
    this.mask = instancedArray(size.masks, 'uint').toAtomic()
    this.filled = instancedArray(size.columns, 'uint').toAtomic()
    this.kernels = this.build(solids)
    const { splatClear, splat, resolve, blurH, blurV } = this.kernels
    this.shadePasses = [splatClear, splat, resolve, blurH, blurV]
  }

  setFrame(index: number, frame: Frame) {
    this.frameData[index * 3 + 1].set(frame.cols, frame.rows, frame.slotBase, frame.station)
    this.frameData[index * 3 + 2].set(frame.words, frame.maskBase, frame.columnBase, frame.cols * frame.rows)
  }

  setFrameRect(index: number, x: number, y: number, width: number, height: number) {
    this.frameData[index * 3].set(x, y, width, height)
  }

  /** Colors of the photos, one RGBA byte quadruple per place */
  setPhotos(renderer: WebGPURenderer, colors: Uint32Array) {
    this.photo.value.array.set(colors)
    this.photo.value.needsUpdate = true
    renderer.compute(this.kernels.reset)
  }

  /** The grid covers the window and a strip around it. Its number of cells doesn't depend on the size of the screen */
  resize(width: number, height: number, padY: number) {
    const { screen, origin, grid, cell } = this.uniforms
    const h = Math.max(4, Math.sqrt((width * (height + padY * 2)) / 34000))
    const padX = h * 4
    screen.value.set(width, height)
    cell.value = h
    origin.value.set(-padX, -padY)
    grid.value.set(
      Math.min(SHADE[0] / 2, Math.ceil((width + padX * 2) / h)),
      Math.min(SHADE[1] / 2, Math.ceil((height + padY * 2) / h))
    )
    const cells = grid.value.x * grid.value.y
    this.kernels.clear.count = cells
    this.kernels.solve.count = cells
    for (const name of ['splatClear', 'resolve', 'blurH', 'blurV']) this.kernels[name].count = cells * 4
  }

  /** What the grid covers, in px */
  get domain() {
    const { origin, grid, cell } = this.uniforms
    return {
      left: origin.value.x,
      top: origin.value.y,
      width: grid.value.x * cell.value,
      height: grid.value.y * cell.value,
    }
  }

  /** One frame. With 0 substeps loose sand stands still, and the photos still follow the page */
  update(renderer: WebGPURenderer, substeps: number) {
    let nodes = this.passes.get(substeps)
    if (!nodes) {
      const { recount, control, clear, scatter, solve, gather } = this.kernels
      nodes = [recount, control]
      for (let i = 0; i < substeps; i++) nodes.push(clear, scatter, solve, gather)
      this.passes.set(substeps, nodes)
    }
    this.uniforms.tick.value++
    renderer.compute(nodes)
    renderer.compute(this.shadePasses)
  }

  /** How many grains are parked, loose and held. A few frames late: it comes back from the GPU */
  async readCounts(renderer: WebGPURenderer) {
    const [parked, loose, held] = new Uint32Array(await renderer.getArrayBufferAsync(this.counters.value))
    return { parked, loose, held }
  }

  dispose() {
    for (const kernel of Object.values(this.kernels)) kernel.dispose()
    for (const map of [this.density, this.shadow, this.blurX]) map.dispose()
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Shader pieces, also used by the material

  frameRect = (index: Node): Node => this.frameNodes.element(uint(index).mul(3))
  frameLattice = (index: Node): Node => this.frameNodes.element(uint(index).mul(3).add(1))
  private frameMemory = (index: Node): Node => this.frameNodes.element(uint(index).mul(3).add(2))

  /** Where a place of a photo is on screen */
  placeOf = (slot: Node, frame: Node): Node => {
    const lattice = this.frameLattice(frame).toVar()
    const rect = this.frameRect(frame).toVar()
    const local = uint(slot).sub(uint(lattice.z)).toVar()
    const cols = uint(lattice.x)
    const at = vec2(float(local.mod(cols)), float(local.div(cols))).add(0.5)
    return rect.xy.add(at.div(lattice.xy).mul(rect.zw))
  }

  /** The sand keeps the color it had, and takes the photo's a moment after it landed */
  colorOf = (info: Node, age: Node): Node => {
    const dye = unpackUnorm4x8(info.z).rgb
    const developed = unpackUnorm4x8(this.photo.element(min(info.x, uint(this.photo.value.count - 1)))).rgb
    return select(info.w.equal(uint(HELD)), mix(dye, developed, smoothstep(0.1, 0.9, age)), dye)
  }

  static HELD = HELD
  static PARKED = PARKED

  shadeUV = (position: Node): Node =>
    position
      .sub(this.uniforms.origin)
      .div(this.uniforms.cell.mul(0.5))
      .div(vec2(...SHADE))

  // -------------------------------------------------------------------------------------------------------------------
  // Kernels

  private build(solids: Texture) {
    const u = this.uniforms as Record<string, Node>
    const { body, info, extra, affine, momentum, field, splats, counters, photo, mask, filled } = this
    const { frameRect, frameLattice, frameMemory } = this
    const i: Node = instanceIndex

    // random numbers: the same in every frame, or new ones
    const fixed = (n: number): Node => hash(i.mul(16).add(n))
    const roll = (n: number): Node =>
      hash(
        i
          .mul(16)
          .add(n)
          .bitXor(u.tick.mul(uint(2654435769)))
      )

    const domain = u.grid.mul(u.cell)
    const distance = (p: Node): Node => (texture(solids, p.sub(u.origin).div(domain)) as Node).level(0).r
    const outward = (p: Node): Node => {
      const e = 2
      const n = vec2(
        distance(p.add(vec2(e, 0))).sub(distance(p.sub(vec2(e, 0)))),
        distance(p.add(vec2(0, e))).sub(distance(p.sub(vec2(0, e))))
      ).toVar()
      return n.div(max(length(n), 1e-4))
    }

    // Which photo a grain belongs to. A permutation of the grains, so every photo gets exactly as many as it has places,
    // and all of them fill at the same time
    const frameFor = (): Node => {
      const place = i
        .mul(uint(1021))
        .mod(max(u.slots, uint(1)))
        .toVar()
      const frame = u.first.toVar()
      const end = uint(0).toVar()
      Loop({ start: u.first, end: u.last, type: 'uint', condition: '<' } as any, ({ i: k }: any) => {
        end.addAssign(uint(frameMemory(k).w))
        frame.assign(k)
        If(place.lessThan(end), () => {
          Break()
        })
      })
      return frame
    }

    const reset = Fn(() => {
      body.element(i).assign(vec4(0, -9999, 0, 0))
      info.element(i).assign(uvec4Of(0, 0, 0xff808080, PARKED))
      extra.element(i).assign(vec4(0))
      affine.element(i).assign(vec4(0))
      If(i.lessThan(uint(mask.value.count)), () => {
        atomicStore(mask.element(i), uint(0))
      })
      If(i.lessThan(uint(filled.value.count)), () => {
        atomicStore(filled.element(i), uint(0))
      })
    })().compute(Math.max(this.count, mask.value.count, filled.value.count))

    const recount = Fn(() => {
      atomicStore(counters.element(i), uint(0))
    })().compute(4)

    // Changes of state, and everything that isn't physics
    const control = Fn(() => {
      const grain = body.element(i)
      const position = grain.xy.toVar()
      const velocity = grain.zw.toVar()
      const data = info.element(i)
      const slot = data.x.toVar()
      const frame = data.y.toVar()
      const dye = data.z.toVar()
      const state = data.w.toVar()
      const more = extra.element(i)
      const stress = more.xy.toVar()
      const age = more.w.add(u.step).toVar()
      const falling = u.down.greaterThan(0)
      const filling = u.mode.equal(uint(MODE.photo))
      const isSpare = i.greaterThanEqual(u.slots) // more grains than places: these stay outside

      If(state.equal(uint(HELD)), () => {
        const lattice = frameLattice(frame).toVar()
        const memory = frameMemory(frame).toVar()
        const local = slot.sub(uint(lattice.z)).toVar()
        const cols = uint(lattice.x)
        const rows = uint(lattice.y)
        const column = local.mod(cols).toVar()
        const row = rows.sub(1).sub(local.div(cols)).toVar() // from the bottom
        const home = this.placeOf(slot, frame).toVar()
        position.y.subAssign(u.shift) // the photo is part of the page: no lag

        // Pour out, from the side that gravity pulls to
        const height = select(falling, float(row), float(rows.sub(1).sub(row))).div(float(rows))
        const across = float(column).div(float(cols))
        const strands = sin(across.mul(23).add(lattice.w.mul(5)))
          .mul(sin(across.mul(61)))
          .mul(0.5)
          .add(0.5)
        const front = height.mul(0.75).add(strands.mul(0.22)).add(fixed(1).mul(0.12))
        If(lattice.w.notEqual(u.station).and(u.since.greaterThan(front)), () => {
          const word = uint(memory.y)
            .add(column.mul(uint(memory.x)))
            .add(row.shiftRight(uint(5)))
          atomicAnd(
            mask.element(word),
            uint(1)
              .shiftLeft(row.bitAnd(uint(31)))
              .bitNot()
          )
          atomicSub(filled.element(uint(memory.z).add(column)), uint(1))
          dye.assign(packUnorm4x8(vec4(this.colorOf(vec4u(slot, frame, dye, state), age), 1)))
          state.assign(uint(LOOSE))
          velocity.assign(vec2(fixed(2).sub(0.5).mul(40), u.down.mul(fixed(3).mul(90))))
          stress.assign(vec2(0))
          affine.element(i).assign(vec4(0))
          age.assign(0)
        }).Else(() => {
          // A spring to its place. Every grain has another one, so a change of the layout moves them like a swarm
          const stiffness = mix(140, 620, fixed(4).mul(fixed(4)))
          velocity.addAssign(home.sub(position).mul(stiffness).mul(u.step))
          velocity.mulAssign(exp(sqrt(stiffness).mul(-1.7).mul(u.step)))
          // and the pointer drags them
          const away = position.sub(u.pointer.xy).toVar()
          const reach = exp(dot(away, away).div(-2600))
          const speed = min(length(u.pointer.zw), 1600)
          const push = u.pointer.zw.mul(0.55).add(
            away
              .div(max(length(away), 1))
              .mul(speed)
              .mul(0.5)
          )
          velocity.addAssign(push.mul(reach).mul(u.step.mul(14)).mul(fixed(5).mul(0.8).add(0.4)))
          position.addAssign(velocity.mul(u.step))
        })
      })
        .ElseIf(state.equal(uint(LOOSE)), () => {
          position.y.subAssign(u.shift.mul(u.grip))
          // loose sand has some inertia of its own when the page is moved
          velocity.y.addAssign(clamp(u.shift.mul(5), -260, 260).mul(u.grip))

          const wanted = filling.and(isSpare.not())
          If(wanted.and(frameLattice(frame).w.notEqual(u.station)), () => {
            frame.assign(frameFor())
          })
          const rect = frameRect(frame).toVar()
          const under = position.y.greaterThan(u.screen.y.add(60))
          const over = position.y.lessThan(-140)
          const photoAhead = select(
            falling,
            under.and(rect.y.add(rect.w).greaterThan(u.screen.y)),
            over.and(rect.y.lessThan(0))
          )
          If(wanted.and(photoAhead), () => {
            // its photo is outside of the window too, and there it doesn't have to fall
            position.assign(clamp(position, rect.xy.add(1), rect.xy.add(rect.zw).sub(1)))
          }).ElseIf(under.or(over), () => {
            state.assign(uint(PARKED))
            age.assign(0)
          })
          If(wanted.and(state.equal(uint(LOOSE))), () => {
            const lattice = frameLattice(frame).toVar()
            const memory = frameMemory(frame).toVar()
            const at = position.sub(rect.xy).div(rect.zw).toVar()
            const inside = at.x
              .greaterThanEqual(0)
              .and(at.x.lessThan(1))
              .and(at.y.greaterThanEqual(0))
              .and(at.y.lessThan(1))
            If(inside, () => {
              const cols = uint(lattice.x).toVar()
              const rows = uint(lattice.y).toVar()
              const columns = uint(memory.z)
              const column = min(uint(at.x.mul(lattice.x)), cols.sub(1)).toVar()
              const taken = atomicLoad(filled.element(columns.add(column))).toVar()
              const level = float(taken).div(lattice.y).mul(rect.w)
              const surface = select(falling, rect.y.add(rect.w).sub(level), rect.y.add(level))
              const next = position.y.add(velocity.y.mul(u.step).mul(1.5))
              const lands = select(falling, next.greaterThanEqual(surface), next.lessThanEqual(surface))
              If(lands, () => {
                // a slope steeper than sand can hold: roll down to a lower column
                const far = uint(roll(1).mul(26)).add(2)
                const near = select(roll(2).lessThan(0.5), column.add(far), column.sub(min(far, column)))
                const other = min(near, cols.sub(1)).toVar()
                const otherTaken = atomicLoad(filled.element(columns.add(other))).toVar()
                If(float(taken).sub(float(otherTaken)).greaterThan(float(far).mul(0.6)), () => {
                  column.assign(other)
                  taken.assign(otherTaken)
                })
                // the last ones look for room anywhere
                Loop(5, ({ i: k }: any) => {
                  If(taken.greaterThanEqual(rows), () => {
                    column.assign(
                      uint(
                        hash(
                          i
                            .mul(16)
                            .add(uint(k))
                            .bitXor(u.tick.mul(uint(40503)))
                        ).mul(lattice.x)
                      )
                    )
                    taken.assign(atomicLoad(filled.element(columns.add(column))))
                  })
                })
                const words = uint(memory.x)
                const base = uint(memory.y).add(column.mul(words)).toVar()
                const found = int(-1).toVar()
                Loop({ start: uint(0), end: words, type: 'uint', condition: '<' } as any, ({ i: k }: any) => {
                  const w = select(falling, k, words.sub(1).sub(k)).toVar()
                  const rest = rows.bitAnd(uint(31))
                  const usable = select(
                    w.equal(words.sub(1)).and(rest.notEqual(uint(0))),
                    uint(1).shiftLeft(rest).sub(1),
                    uint(0xffffffff)
                  )
                  const free = atomicLoad(mask.element(base.add(w)))
                    .bitNot()
                    .bitAnd(usable)
                    .toVar()
                  If(free.notEqual(uint(0)), () => {
                    const bit = select(falling, countTrailingZeros(free), uint(31).sub(countLeadingZeros(free))).toVar()
                    const flag = uint(1).shiftLeft(bit).toVar()
                    const before = atomicOr(mask.element(base.add(w)), flag).toVar()
                    // another grain can have been faster. Then this one tries again in the next frame
                    If(before.bitAnd(flag).equal(uint(0)), () => {
                      found.assign(int(w.mul(32).add(bit)))
                    })
                    Break()
                  })
                })
                If(found.greaterThanEqual(int(0)), () => {
                  atomicAdd(filled.element(columns.add(column)), uint(1))
                  const row = rows.sub(1).sub(uint(found))
                  slot.assign(uint(lattice.z).add(row.mul(cols)).add(column))
                  state.assign(uint(HELD))
                  velocity.mulAssign(0.25)
                  age.assign(0)
                }).Else(() => {
                  velocity.mulAssign(0.5)
                })
              })
            })
          })
        })
        .Else(() => {
          const share = float(i).div(float(this.count))
          const allowed = share.lessThan(u.quota).and(filling.not().or(isSpare.not()))
          If(allowed.and(roll(3).lessThan(0.3)), () => {
            const x = roll(4).mul(u.screen.x).toVar()
            If(filling, () => {
              frame.assign(frameFor())
              const rect = frameRect(frame)
              // three streams that move from side to side, so the sand comes in heaps
              const stream = float(i.mod(uint(3)))
              const sway = sin(u.time.mul(stream.mul(0.37).add(1.1)).add(stream.mul(2.1)).add(float(frame).mul(1.7)))
              const scatter = roll(4).add(roll(5)).add(roll(6)).div(3).sub(0.5)
              const across = select(roll(7).lessThan(0.2), roll(4), sway.mul(0.42).add(0.5).add(scatter.mul(0.42)))
              x.assign(rect.x.add(rect.z.mul(clamp(across, 0.03, 0.97))))
              const memory = frameMemory(frame)
              dye.assign(photo.element(uint(frameLattice(frame).z.add(roll(8).mul(memory.w.sub(1))))))
            })
              .ElseIf(u.mode.equal(uint(MODE.flow)), () => {
                // three spouts that sweep over the heading. Each pours a photo, row by row
                const spout = float(i.mod(uint(3)))
                const sweep = sin(u.time.mul(0.31).add(spout.mul(2.1)))
                  .mul(0.4)
                  .add(sin(u.time.mul(0.83).add(spout.mul(4))).mul(0.07))
                const spread = roll(4).add(roll(5)).add(roll(6)).div(3).sub(0.5)
                x.assign(u.screen.x.mul(sweep.add(0.5).add(spread.mul(0.26))))
                const lattice = frameLattice(0)
                // the rows with the sunset. The sky is as pale as the page, the beach as black as the letters
                const row = sin(u.time.mul(0.21).add(spout.mul(1.9)))
                  .mul(0.09)
                  .add(0.44)
                  .add(roll(7).mul(0.05))
                const source = uint(
                  floor(row.mul(lattice.y))
                    .mul(lattice.x)
                    .add(floor(roll(8).mul(lattice.x)))
                )
                dye.assign(photo.element(source))
              })
              .Else(() => {
                // layers, each with the colors of another photo
                const layer = uint(share.mul(9).add(roll(5).mul(0.7)))
                  .mul(uint(5))
                  .add(uint(1))
                  .mod(max(u.frames, uint(1)))
                dye.assign(photo.element(uint(frameLattice(layer).z.add(roll(8).mul(frameMemory(layer).w.sub(1))))))
              })
            const lead = roll(9).mul(60).add(8)
            position.assign(vec2(x, select(falling, lead.negate(), u.screen.y.add(lead))))
            velocity.assign(vec2(roll(10).sub(0.5).mul(70), u.down.mul(roll(11).mul(260).add(560))))
            stress.assign(vec2(0))
            affine.element(i).assign(vec4(0))
            state.assign(uint(LOOSE))
            age.assign(0)
          })
        })

      grain.assign(vec4(position, velocity))
      data.assign(vec4u(slot, frame, dye, state))
      more.assign(vec4(stress, more.z, age))
      atomicAdd(counters.element(state), uint(1))
    })().compute(this.count, [64])

    const cellIndex = (c: Node): Node => uint(c.x).add(uint(c.y).mul(uint(u.grid.x)))
    const clear = Fn(() => {
      for (let k = 0; k < 3; k++) atomicStore(momentum.element(i.mul(3).add(k)), int(0))
    })().compute(1, [64])

    // Quadratic B-spline weights of the 3x3 cells around a point given in cells
    const kernel = (at: Node) => {
      const base = floor(at.sub(0.5)).toVar()
      const fx = at.sub(base).toVar()
      const w0 = vec2(1.5).sub(fx)
      const w2 = fx.sub(0.5)
      const w = [w0.mul(w0).mul(0.5), vec2(0.75).sub(fx.sub(1).mul(fx.sub(1))), w2.mul(w2).mul(0.5)].map((n: Node) =>
        n.toVar()
      )
      return { base, fx, w }
    }
    const each = (k: ReturnType<typeof kernel>, visit: (cell: Node, offset: Node, weight: Node) => void) => {
      for (let y = 0; y < 3; y++)
        for (let x = 0; x < 3; x++) {
          const step = vec2(x, y)
          visit(k.base.add(step), step.sub(k.fx), k.w[x].x.mul(k.w[y].y))
        }
    }
    const inGrid = (at: Node): Node =>
      at.x
        .greaterThan(1)
        .and(at.y.greaterThan(1))
        .and(at.x.lessThan(u.grid.x.sub(2)))
        .and(at.y.lessThan(u.grid.y.sub(2)))

    // Density 1 is sand at rest. The speed of sound sets how stiff it is, and how small the time step has to be
    const sound = u.dt.reciprocal().mul(0.4) // cells per second
    const pressureOf = (density: Node): Node => {
      const d = min(density, 1.7)
      return sound
        .mul(sound)
        .div(3)
        .mul(max(d.mul(d).mul(d).sub(1), 0))
    }

    // Grains to grid. Only every Nth grain, with the mass of its neighbors
    const scatter = Fn(() => {
      const g = i.mul(uint(this.carrierStride)).toVar()
      const grain = body.element(g).toVar()
      const at = grain.xy.sub(u.origin).div(u.cell).toVar()
      If(info.element(g).w.equal(uint(LOOSE)).and(inGrid(at)), () => {
        const s = extra.element(g).toVar()
        const mass = u.spacing.mul(u.spacing).div(u.cell.mul(u.cell)).mul(this.carrierStride).toVar()
        const v = grain.zw.div(u.cell).toVar()
        const c = affine.element(g).toVar()
        const p = pressureOf(s.z).toVar()
        const push = u.dt.mul(4).mul(mass).div(max(s.z, 0.5)).toVar()
        // rows of  mass * C - dt * volume * 4 * stress
        const rowX = c.xy
          .mul(mass)
          .sub(vec2(s.x.sub(p), s.y).mul(push))
          .toVar()
        const rowY = c.zw
          .mul(mass)
          .sub(vec2(s.y, s.x.negate().sub(p)).mul(push))
          .toVar()
        each(kernel(at), (cell, offset, weight) => {
          const index = cellIndex(cell).mul(3).toVar()
          const m = v
            .mul(mass)
            .add(vec2(dot(rowX, offset), dot(rowY, offset)))
            .mul(weight)
          atomicAdd(momentum.element(index), int(m.x.mul(FIXED)))
          atomicAdd(momentum.element(index.add(1)), int(m.y.mul(FIXED)))
          atomicAdd(momentum.element(index.add(2)), int(mass.mul(weight).mul(FIXED)))
        })
      })
    })().compute(Math.floor(this.count / this.carrierStride), [64])

    // Sand against a surface: it can't go in, and friction takes some of the rest
    const slide = (v: Node, normal: Node, friction: number) => {
      const into = dot(v, normal).toVar()
      If(into.lessThan(0), () => {
        const along = v.sub(normal.mul(into)).toVar()
        const speed = max(length(along), 1e-4)
        v.assign(along.mul(max(float(1).add(into.mul(friction).div(speed)), 0)))
      })
    }

    const solve = Fn(() => {
      const m = float(atomicLoad(momentum.element(i.mul(3).add(2))))
        .div(FIXED)
        .toVar()
      const cell = vec2(float(i.mod(uint(u.grid.x))), float(i.div(uint(u.grid.x))))
      const p = cell.mul(u.cell).add(u.origin).toVar()
      const d = distance(p).toVar()
      const v = vec2(0).toVar()
      If(m.greaterThan(1e-5), () => {
        v.assign(
          vec2(float(atomicLoad(momentum.element(i.mul(3)))), float(atomicLoad(momentum.element(i.mul(3).add(1)))))
            .div(FIXED)
            .div(m)
        )
        v.addAssign(u.gravity.div(u.cell).mul(u.dt))
        // the grid is coarser than the letters: let it reach in a little, the grains do the rest
        If(d.lessThan(u.cell.mul(-0.3)), () => {
          slide(v, outward(p), 0.55)
        })
        If(p.x.lessThan(0), () => {
          slide(v, vec2(1, 0), 0.3)
        })
        If(p.x.greaterThan(u.screen.x), () => {
          slide(v, vec2(-1, 0), 0.3)
        })
        If(p.y.lessThan(0).and(u.openTop.lessThan(0.5)), () => {
          slide(v, vec2(0, 1), 0.4)
        })
        If(p.y.greaterThan(u.screen.y).and(u.openBottom.lessThan(0.5)), () => {
          slide(v, vec2(0, -1), 0.4)
        })
      })
      field.element(i).assign(vec4(v.mul(u.cell), m, d))
    })().compute(1, [64])

    // Grid to grains
    const gather = Fn(() => {
      const state = info.element(i).w
      const grain = body.element(i)
      const position = grain.xy.toVar()
      const at = position.sub(u.origin).div(u.cell).toVar()
      If(state.equal(uint(LOOSE)).and(inGrid(at)), () => {
        const free = grain.zw.add(u.gravity.mul(u.dt)).toVar()
        const v = vec2(0).toVar()
        const bx = vec2(0).toVar()
        const by = vec2(0).toVar()
        const density = float(0).toVar()
        const solid = float(0).toVar()
        each(kernel(at), (cell, offset, weight) => {
          const f = field.element(cellIndex(cell)).toVar()
          const w = weight.toVar()
          v.addAssign(f.xy.mul(w))
          bx.addAssign(offset.mul(f.x.mul(w)))
          by.addAssign(offset.mul(f.y.mul(w)))
          density.addAssign(f.z.mul(w))
          solid.addAssign(f.w.mul(w))
        })
        // thin sand is a spray of single grains, dense sand moves together
        const together = smoothstep(0.12, 0.6, density).toVar()
        // Some sand comes to rest on a paragraph, and a photo further down waits for it. After a while it falls through
        const waited = min(extra.element(i).w, u.since)
        const late = u.mode
          .equal(uint(MODE.photo))
          .and(waited.greaterThan(fixed(13).mul(3).add(2.5)))
          .toVar()
        If(late, () => {
          together.assign(0)
        })
        v.assign(mix(free, v, together))
        const c = vec4(bx, by).mul(float(4).div(u.cell).mul(together)).toVar()

        // Shear stress grows with the deformation, up to a share of the pressure. Below that, sand is a solid
        const s = extra.element(i).toVar()
        const stiffness = sound.mul(sound).mul(0.5)
        const spin = c.y.sub(c.z).mul(0.5)
        const sx = s.x.add(u.dt.mul(stiffness.mul(c.x.sub(c.w)).add(spin.mul(2).mul(s.y)))).toVar()
        const sy = s.y.add(u.dt.mul(stiffness.mul(c.y.add(c.z)).sub(spin.mul(2).mul(s.x)))).toVar()
        const limit = pressureOf(density).mul(0.62)
        const size = sqrt(sx.mul(sx).add(sy.mul(sy)))
        const yields = min(limit.div(max(size, 1e-4)), 1).toVar()

        // steer to the photo that waits for this grain, harder the closer it gets
        If(u.mode.equal(uint(MODE.photo)).and(i.lessThan(u.slots)), () => {
          const rect = frameRect(info.element(i).y).toVar()
          const goal = clamp(position.x, rect.x.add(rect.z.mul(0.04)), rect.x.add(rect.z.mul(0.96)))
          const gap = select(u.down.greaterThan(0), rect.y.sub(position.y), position.y.sub(rect.y.add(rect.w)))
          const pull = smoothstep(30, 460, abs(gap)).oneMinus().mul(9).add(1.5)
          v.x.addAssign(clamp(goal.sub(position.x), -260, 260).mul(pull).mul(u.dt).mul(4))
        })

        // the pointer is a solid ball
        const away = position.sub(u.pointer.xy).toVar()
        const ball = length(away).toVar()
        If(ball.lessThan(52), () => {
          const n = away.div(max(ball, 1))
          v.addAssign(
            n
              .mul(float(52).sub(ball))
              .mul(u.dt)
              .mul(260)
              .add(u.pointer.zw.mul(u.dt.mul(7)))
          )
        })

        // air: single grains flutter, or thin sand falls in threads
        const flutter = sin(u.time.mul(fixed(10).mul(14).add(5)).add(fixed(11).mul(6.283)))
        v.x.addAssign(flutter.mul(float(1).sub(together)).mul(fixed(12).mul(900).add(200)).mul(u.dt))
        v.mulAssign(exp(u.dt.mul(-0.35)))
        const speed = length(v)
        v.mulAssign(min(float(1900).div(max(speed, 1)), 1))
        position.addAssign(v.mul(u.dt))

        // letters. The grid knows if one is near, the texture where exactly
        If(solid.lessThan(u.cell.mul(1.6)).and(late.not()), () => {
          const skin = fixed(6).mul(1.2).add(0.4)
          const d = distance(position).toVar()
          If(d.lessThan(skin), () => {
            const n = outward(position).toVar()
            position.addAssign(n.mul(min(skin.sub(d), u.cell)))
            const into = dot(v, n).toVar()
            If(into.lessThan(0), () => {
              // single grains bounce, each in its own direction
              const bounce = fixed(7).mul(0.35).mul(float(1).sub(together))
              v.subAssign(n.mul(into.mul(float(1).add(bounce))))
              v.addAssign(vec2(n.y.negate(), n.x).mul(into).mul(fixed(8).sub(0.5)).mul(0.5).mul(float(1).sub(together)))
              v.mulAssign(0.985)
            })
          })
        })

        // edges of the window
        position.x.assign(clamp(position.x, fixed(9).mul(1.5), u.screen.x.sub(fixed(9).mul(1.5))))
        If(u.openTop.lessThan(0.5), () => {
          position.y.assign(max(position.y, fixed(9).mul(1.5)))
        })
        If(u.openBottom.lessThan(0.5), () => {
          position.y.assign(min(position.y, u.screen.y.sub(fixed(9).mul(1.5))))
        })

        grain.assign(vec4(position, v))
        affine.element(i).assign(c)
        extra.element(i).assign(vec4(sx.mul(yields), sy.mul(yields), density, s.w))
      })
    })().compute(this.count, [64])

    // Density of all sand on screen, for light and shadow
    const shadeSize = u.grid.mul(2)
    const shadeWidth = uint(shadeSize.x)
    const splatClear = Fn(() => {
      atomicStore(splats.element(i), uint(0))
    })().compute(1, [64])

    const splat = Fn(() => {
      const data = info.element(i).toVar()
      const at = body.element(i).xy.sub(u.origin).div(u.cell.mul(0.5)).toVar()
      const inside = at.x
        .greaterThanEqual(0)
        .and(at.y.greaterThanEqual(0))
        .and(at.x.lessThan(shadeSize.x))
        .and(at.y.lessThan(shadeSize.y))
      If(data.w.notEqual(uint(PARKED)).and(inside), () => {
        const held = data.w.equal(uint(HELD))
        const pitch = select(held, frameRect(data.y).z.div(frameLattice(data.y).x), u.spacing)
        const mass = pitch.mul(pitch).div(u.cell.mul(u.cell).mul(0.25))
        atomicAdd(splats.element(uint(at.x).add(uint(at.y).mul(shadeWidth))), uint(mass.mul(4096)))
      })
    })().compute(this.count, [64])

    const texel = () => uvec2(i.mod(shadeWidth), i.div(shadeWidth))
    const resolve = Fn(() => {
      const c = texel().toVar()
      const sum = float(0).toVar()
      const w = [0.25, 0.5, 0.25]
      for (let y = -1; y <= 1; y++)
        for (let x = -1; x <= 1; x++) {
          const px = clamp(int(c.x).add(x), int(0), int(shadeSize.x).sub(1))
          const py = clamp(int(c.y).add(y), int(0), int(shadeSize.y).sub(1))
          const value = atomicLoad(splats.element(uint(px).add(uint(py).mul(shadeWidth))))
          sum.addAssign(float(value).mul(w[x + 1] * w[y + 1]))
        }
      textureStore(this.density, c, vec4(sum.div(4096), 0, 0, 1)).toWriteOnly()
    })().compute(1, [64])

    const blur = (from: Texture, to: StorageTexture, dx: number, dy: number) =>
      Fn(() => {
        const c = texel().toVar()
        const sum = float(0).toVar()
        const weights = [0.2, 0.17, 0.12, 0.07, 0.04]
        for (let k = -4; k <= 4; k++) {
          const at = clamp(int(dx).mul(k).add(int(c.x)), int(0), int(shadeSize.x).sub(1))
          const down = clamp(int(dy).mul(k).add(int(c.y)), int(0), int(shadeSize.y).sub(1))
          sum.addAssign(min((textureLoad(from, uvec2(uint(at), uint(down))) as Node).x, 1).mul(weights[Math.abs(k)]))
        }
        textureStore(to, c, vec4(sum, 0, 0, 1)).toWriteOnly()
      })().compute(1, [64])

    return {
      reset,
      recount,
      control,
      clear,
      scatter,
      solve,
      gather,
      splatClear,
      splat,
      resolve,
      blurH: blur(this.density, this.blurX, 1, 0),
      blurV: blur(this.blurX, this.shadow, 0, 1),
    }
  }
}

function shadeTexture() {
  const map = new StorageTexture(SHADE[0], SHADE[1])
  map.type = HalfFloatType
  map.minFilter = LinearFilter
  map.magFilter = LinearFilter
  map.generateMipmaps = false
  return map
}

const vec4u = (x: Node, y: Node, z: Node, w: Node): Node => uvec4(x, y, z, w)
const uvec4Of = (x: number, y: number, z: number, w: number): Node => uvec4(uint(x), uint(y), uint(z), uint(w))
const abs = (x: Node): Node => max(x, x.negate())
