import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useScrollbar, useScrollRig, useWindowSize } from '@14islands/r3f-scroll-rig'
import type { WebGPURenderer } from 'three/webgpu'

import { buildLattices, readPhotos, type Lattice, type Station } from './lattice'
import { createSandMeshes } from './material'
import { MODE, Simulation, MAX_FRAMES } from './simulation'
import { renderSolids, solidTarget } from './Solid'
import { useSand, world, type Photo } from './world'

const GRAVITY = 1500 // px/s²
const RAMP = 1.9 // seconds to pour everything in
const REST = 1.2 // seconds the simulation goes on after the last thing happened

type Scene = { simulation: Simulation; lattices: Lattice[]; stations: Station[] }

/** Runs the simulation and draws the grains. One per canvas, next to the rig's children */
export function Sand({ grains, stride, overscan }: { grains: number; stride: number; overscan: number }) {
  const renderer = useThree((s) => s.gl) as unknown as WebGPURenderer
  const invalidate = useThree((s) => s.invalidate)
  const window = useWindowSize()
  const { scroll } = useScrollbar()
  const { requestRender } = useScrollRig()
  const xray = useSand((s) => s.xray)

  const [scene, setScene] = useState<Scene>()
  const meshes = useMemo(() => scene && createSandMeshes(scene.simulation, solidTarget.texture), [scene?.simulation])
  const simulation = scene?.simulation

  // -- Lattices: measured from the page, again when the window changes ------------------------------------------------
  const built = useRef({ version: -1, key: '', busy: false })
  const measure = async () => {
    const photos = [...world.photos].sort(inPageOrder).slice(0, MAX_FRAMES)
    const key = `${window.width}x${window.height}:${photos.map((p) => p.image.src).join()}`
    if (scene && key === built.current.key) {
      // only the layout changed: the grains keep their places, and fly to where those are now
      const byImage = new Map(photos.map((p) => [p.image, p]))
      scene.lattices.forEach((lattice) => (lattice.photo = byImage.get(lattice.photo.image) || lattice.photo))
      return
    }
    built.current.busy = true
    const { lattices, stations, ...size } = buildLattices(photos, grains)
    const colors = await readPhotos(lattices, size.slots)
    built.current = { version: world.version, key, busy: false }
    // room for other window sizes, so a resize doesn't compile the shaders again
    const fits =
      simulation &&
      size.slots <= simulation.photo.value.count &&
      size.masks <= capacity(stations.length, grains).masks &&
      size.columns <= capacity(stations.length, grains).columns
    const next = fits
      ? simulation
      : new Simulation(grains, stride, capacity(stations.length, grains), solidTarget.texture)
    lattices.forEach((lattice, i) => next.setFrame(i, lattice))
    const all = new Uint32Array(next.photo.value.count)
    all.set(colors)
    next.setPhotos(renderer, all)
    director.current = createDirector()
    setScene({ simulation: next, lattices, stations })
    useSand.setState({ status: 'running', grains })
    invalidate()
  }

  useEffect(() => () => simulation?.dispose(), [simulation])
  useEffect(() => () => meshes?.dispose(), [meshes])

  // -- Pointer --------------------------------------------------------------------------------------------------------
  const pointer = useRef({ x: -9999, y: -9999, vx: 0, vy: 0, lastX: -9999, lastY: -9999 })
  const wake = useRef(0)
  useEffect(() => {
    const move = (event: PointerEvent) => {
      pointer.current.x = event.clientX
      pointer.current.y = event.clientY
      wake.current = performance.now()
      invalidate()
    }
    const leave = () => Object.assign(pointer.current, { x: -9999, y: -9999, lastX: -9999, lastY: -9999 })
    globalThis.addEventListener('pointermove', move, { passive: true })
    globalThis.addEventListener('pointerdown', move, { passive: true })
    globalThis.addEventListener('touchend', leave)
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      globalThis.removeEventListener('pointermove', move)
      globalThis.removeEventListener('pointerdown', move)
      globalThis.removeEventListener('touchend', leave)
      document.documentElement.removeEventListener('pointerleave', leave)
    }
  }, [invalidate])

  // -- Every frame, after the rig has moved everything (1) and before it renders (1000) --------------------------------
  const director = useRef(createDirector())
  const lastVersion = useRef(-1)
  const settleTimer = useRef(0)
  const readback = useRef({ busy: false, at: 0 })

  useFrame((three, frameDelta) => {
    if (world.version !== lastVersion.current && !built.current.busy) {
      // wait until the page has settled: images register one after the other, and a window is resized in many steps
      settleTimer.current = settleTimer.current || performance.now()
      if (performance.now() - settleTimer.current > (scene ? 60 : 120)) {
        lastVersion.current = world.version
        settleTimer.current = 0
        if (world.photos.size) void measure()
      }
      invalidate()
    }
    if (!scene || !simulation || built.current.busy) return

    const u = simulation.uniforms
    const now = performance.now()
    const step = Math.min(Math.max(frameDelta, 1 / 240), 1 / 40)
    const { width, height } = window
    const state = director.current

    // the page
    simulation.resize(width, height, Math.max(170, height * overscan))
    const shift = state.scrollY === undefined ? 0 : scroll.y - state.scrollY
    state.scrollY = scroll.y
    scene.lattices.forEach(({ photo: { tracker } }, i) => {
      const { rect } = tracker
      simulation.setFrameRect(i, rect.left - scroll.x, rect.top - scroll.y, rect.width, rect.height)
    })
    renderSolids(renderer, simulation.domain, window)

    // which part of it gets the sand
    // Early: the next photo is poured while the last one is still on screen. The line that decides moves with the scroll
    // direction, low on the way down and high on the way up
    state.line = Math.min(Math.max(state.line + (shift / height) * 0.9, 0.1), 0.92)
    const place = findPlace(scene, scroll.y + height * state.line, state.station)
    if (place && place.station !== state.station) {
      state.down = state.station === undefined || place.station > state.station ? 1 : -1
      state.station = place.station
      state.since = 0
      state.quota = 0
      // coming from below it's a full turn already. Don't spin to it
      state.angle = turn(place.pinned?.() ?? 0) * Math.PI * 2
      wake.current = now
    }
    if (!place) return
    state.since += step

    const flowing = place.mode === 'flow'
    const boxed = place.mode === 'box'
    const share = flowing ? 0.34 : 1
    state.quota = Math.min(share, state.quota + (step / RAMP) * share)
    const pinned = place.pinned?.() ?? 0
    const angle = boxed ? turn(pinned) * Math.PI * 2 : 0
    state.angle += (angle - state.angle) * (1 - Math.exp(-step * 9))
    const pull = boxed ? GRAVITY * 0.75 : GRAVITY * state.down
    if (boxed) state.down = 1

    u.mode.value = flowing ? MODE.flow : boxed ? MODE.box : MODE.photo
    u.station.value = place.station
    u.first.value = place.first ?? 0
    u.last.value = place.last ?? 0
    u.slots.value = place.slots ?? 0
    u.frames.value = scene.lattices.length
    u.since.value = state.since
    u.quota.value = state.quota
    u.down.value = state.down
    u.gravity.value.set(boxed ? -Math.sin(state.angle) * pull : 0, boxed ? Math.cos(state.angle) * pull : pull)
    u.step.value = step
    u.time.value += step
    u.shift.value = shift
    u.grip.value = boxed && pinned > 0 && pinned < 1 ? 0 : 1

    // The window is a floor until the photo comes into view. Then the sand drops into it
    const top = place.top - scroll.y
    const bottom = place.bottom - scroll.y
    u.openTop.value = boxed ? Number(Math.cos(state.angle) > 0.4) : state.down > 0 || flowing || bottom > 24 ? 1 : 0
    u.openBottom.value = boxed ? 0 : flowing || state.down < 0 || top < height - 24 ? 1 : 0

    const spacing = place.spacing ?? (boxed ? Math.sqrt((0.36 * width * height) / grains) : state.spacing)
    state.spacing += (spacing - state.spacing) * (1 - Math.exp(-step * 5))
    if (!state.started) state.spacing = spacing
    state.started = true
    u.spacing.value = state.spacing

    // the pointer, with its speed
    const p = pointer.current
    const known = p.lastX > -9000 && p.x > -9000
    const follow = 1 - Math.exp(-step * 24)
    p.vx += ((known ? (p.x - p.lastX) / step : 0) - p.vx) * follow
    p.vy += ((known ? (p.y - p.lastY) / step : 0) - p.vy) * follow
    p.lastX = p.x
    p.lastY = p.y
    u.pointer.value.set(p.x, p.y, p.vx, p.vy)

    // Asleep when every place is taken and nobody touches anything: no compute, no frames
    const { counts } = useSand.getState()
    if (Math.abs(shift) > 0.01) wake.current = now
    const complete = !flowing && !boxed && state.since > RAMP && counts.held >= (place.slots ?? 0)
    const awake = !complete || now - wake.current < REST * 1000
    const target = boxed ? 1 / 480 : 1 / 300
    const substeps = complete ? 1 : Math.min(Math.max(Math.round(step / target), 1), 10)
    u.dt.value = step / substeps > target * 1.3 ? target : step / substeps
    simulation.update(renderer, substeps)
    if (meshes) renderer.compute(meshes.paint as any)
    if (import.meta.env.DEV)
      Object.assign(globalThis, {
        __sand: {
          time: u.time.value,
          since: state.since,
          substeps,
          simulation,
          renderer,
          scene: three.scene,
          camera: three.camera,
        },
      })
    requestRender()
    if (awake) invalidate()

    if (now - readback.current.at > 200 && !readback.current.busy) {
      readback.current = { busy: true, at: now }
      const { station } = place
      simulation.readCounts(renderer).then(
        (counts) => {
          readback.current.busy = false
          // from before the station changed
          if (director.current.station === station && director.current.since > 0.1)
            useSand.setState({ counts, station })
        },
        () => {} // the canvas is gone, and the buffer with it
      )
    }
    if (useSand.getState().awake !== awake) useSand.setState({ awake })
  }, 10)

  if (!meshes) return null
  return (
    <>
      <primitive object={meshes.shadow} visible={!xray} />
      <primitive object={meshes.grains} />
      <primitive object={meshes.xray} visible={xray} />
      <Bounds simulation={simulation!} meshes={meshes} />
    </>
  )
}

/** The flat meshes cover what the grid covers */
function Bounds({ simulation, meshes }: { simulation: Simulation; meshes: ReturnType<typeof createSandMeshes> }) {
  const window = useWindowSize()
  useFrame(() => {
    const { left, top, width, height } = simulation.domain
    for (const mesh of [meshes.shadow, meshes.xray]) {
      mesh.position.set(left + width / 2 - window.width / 2, window.height / 2 - top - height / 2, 0)
      mesh.scale.set(width, height, 1)
    }
  }, 11)
  return null
}

const capacity = (stations: number, grains: number) => ({
  slots: stations * grains,
  masks: Math.ceil((stations * grains) / 16),
  columns: 32768,
})

const inPageOrder = (a: Photo, b: Photo) =>
  a.station - b.station || a.tracker.rect.top - b.tracker.rect.top || a.tracker.rect.left - b.tracker.rect.left

// one full turn, with a rest at both ends
const turn = (p: number) => {
  const t = Math.min(Math.max((p - 0.08) / 0.84, 0), 1)
  return t * t * (3 - 2 * t)
}

const createDirector = () => ({
  station: undefined as number | undefined,
  scrollY: undefined as number | undefined,
  line: 0.6,
  down: 1,
  since: 0,
  quota: 0,
  angle: 0,
  spacing: 1.5,
  started: false,
})

type Place = {
  station: number
  mode: 'flow' | 'box' | 'photo'
  top: number
  bottom: number
  pinned?: () => number
  first?: number
  last?: number
  slots?: number
  spacing?: number
}

/** The station at a height of the page, or the closest one. The current one is a bit closer than it is */
function findPlace({ lattices, stations }: Scene, y: number, current?: number) {
  const places: Place[] = [...world.zones].map(({ tracker: { rect }, ...zone }) => ({
    ...zone,
    top: rect.top,
    bottom: rect.bottom,
  }))
  for (const { station, first, last, slots } of stations) {
    const own = lattices.slice(first, last)
    const { rect } = own[0].photo.tracker
    places.push({
      station,
      mode: 'photo',
      first,
      last,
      slots,
      spacing: rect.width / own[0].cols,
      top: Math.min(...own.map((l) => l.photo.tracker.rect.top)),
      bottom: Math.max(...own.map((l) => l.photo.tracker.rect.bottom)),
    })
  }
  const distance = (p: Place) => Math.max(p.top - y, y - p.bottom, 0) - (p.station === current ? 40 : 0)
  return places.sort((a, b) => distance(a) - distance(b))[0] as Place | undefined
}
