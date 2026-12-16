// Page transitions with @14islands/react-page-transitions, modeled on a production site (Cartier 365):
// - out-in transitions driven by timeouts only (no CSS animation detection)
// - persistent meshes (UseCanvas dispose={false} + id) pre-rendered in the GlobalCanvas children with no tracker,
//   picked up by a tracker on each page that uses them
// - Lenis stopped while a transition runs, the page scrolled to the top (or the saved position on back
//   navigation) with a native window.scroll() once the new page enters
// - an image mesh positioned by useTracker in useFrame, a model in a ScrollScene
//
// Pages (control `route`, or URL param `route`):
//   home   thumbnail (hero mesh) far down, two tracked boxes
//   a      hero (hero mesh), model (model mesh), one tracked box
//   b      hero and model in other places
//   about  no persistent mesh users
// Params: scale=0.01 (scaleMultiplier), exit/enter/appear (ms), noManualUpdate (skip the tracker update the
// production site runs on every transition state change), frameloop
// Controls: route, tick (re-render the root without navigating, like an App re-render on a hash change)
// rig.values.navigate(route, { back }) saves the scroll position of the current page and navigates
import React, { useEffect, useLayoutEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type { Mesh } from 'three'
import { PageTransitions, usePageTransition, TransitionState } from '@14islands/react-page-transitions'
import { UseCanvas, ScrollScene, useTracker, useScrollRig, useScrollbar } from '@14islands/r3f-scroll-rig'
import { TestCanvas, BoxMesh, rig, num, bool, param, useControl, useMountLog, controls } from '../harness'
import { TestScrollbar } from './basic'

const HERO = '#ff00ff'
const MODEL = '#00ffff'

// ---------------------------------------------------------------------------
// Navigation with saved scroll positions (the site's usePreserveScroll)

const savedScroll: Record<string, number> = {}
let historyNav = false

function currentRoute(): string {
  return controls.getState().route ?? param('route', 'home')
}

function navigate(route: string, { back = false } = {}) {
  const from = currentRoute()
  savedScroll[from] = window.scrollY
  historyNav = back
  rig.event('navigate', { from, to: route, back, scrollY: window.scrollY })
  rig.set({ route })
}
rig.values.navigate = navigate
rig.values.savedScroll = savedScroll

function PreserveScroll({ route }: { route: string }) {
  const { transitionStateTo } = usePageTransition() as any
  useEffect(() => {
    if (transitionStateTo !== TransitionState.ENTER) return
    const top = historyNav ? (savedScroll[route] ?? 0) : 0
    historyNav = false
    window.scroll({ top, behavior: 'instant' as ScrollBehavior })
    rig.event('scroll-reset', { top, scrollY: window.scrollY })
  }, [transitionStateTo, route])
  return null
}

// Stops Lenis while a page transition runs (the site's ScrollToggler)
function ScrollToggler() {
  const { transitionStateTo } = usePageTransition() as any
  const transitioning = transitionStateTo !== TransitionState.ENTERED && transitionStateTo !== TransitionState.APPEARED
  const scrollbar = useScrollbar()
  useEffect(() => {
    if (transitioning) scrollbar.__lenis?.stop()
    else scrollbar.__lenis?.start()
  }, [transitioning, scrollbar])
  return null
}

function TransitionWatcher() {
  const { transitionStateTo, transitionStateFrom, from, to } = usePageTransition() as any
  useLayoutEffect(() => {
    rig.event('transition-to', { state: transitionStateTo, path: to })
  }, [transitionStateTo])
  useLayoutEffect(() => {
    rig.event('transition-from', { state: transitionStateFrom, path: from })
  }, [transitionStateFrom])
  rig.values.transition = { to: transitionStateTo, from: transitionStateFrom, toPath: to, fromPath: from }
  return null
}

// ---------------------------------------------------------------------------
// Canvas side

// Image positioned by its tracker every frame, like the site's ImageScene
function PersistentImage({ track, inactive, transitionState }: any) {
  const id = useMountLog('hero-image')
  const mesh = useRef<Mesh>(null!)
  const invalidate = useThree((s) => s.invalidate)
  const { requestRender } = useScrollRig()
  const { scale, position, update, scrollState } = useTracker(track, { rootMargin: '100%' })
  const manualUpdate = !bool('noManualUpdate')

  useEffect(() => {
    // the site does this to "make 100% sure we have new position after scroll to top"
    if (manualUpdate) update({ scroll: { x: 0, y: window.scrollY } } as any)
    requestRender()
    invalidate()
  }, [transitionState, scale.x, scale.y])

  useFrame(() => {
    const attached = !!track?.current?.isConnected
    const visible = attached && !inactive && scrollState.inViewport
    mesh.current.visible = visible
    mesh.current.position.set(position.x, position.y, 0)
    mesh.current.scale.set(scale.x || 1, scale.y || 1, 1)
    if (visible) requestRender()
  })

  rig.values.heroImage = { id, trackId: track?.current?.id ?? null, inactive: !!inactive, transitionState }
  useLayoutEffect(() => {
    rig.objects['hero-image'] = mesh.current
  }, [])

  return (
    <mesh
      ref={mesh}
      visible={false}
      onClick={(e) => {
        if (!mesh.current.visible) return
        e.stopPropagation()
        rig.event('click', { name: 'hero-image', trackId: track?.current?.id })
        if (track?.current?.dataset.href) navigate(track.current.dataset.href)
      }}
    >
      <planeGeometry />
      <meshBasicMaterial color={HERO} toneMapped={false} />
    </mesh>
  )
}

// `track = {}` default: a new object on every render, like the site
function HeroImageScene({ track = {}, ...props }: any) {
  return (
    <UseCanvas dispose={false} id="hero" {...props} track={track}>
      {({ key, ...childProps }: any) => <PersistentImage {...childProps} />}
    </UseCanvas>
  )
}

// UseCanvas tunnels `track` to its element child, as on the site
const TunneledScrollScene = ScrollScene as React.ComponentType<any>

function ModelScene({ track = {}, ...props }: any) {
  return (
    <UseCanvas dispose={false} id="model" {...props} track={track}>
      <TunneledScrollScene>
        {(sceneProps: any) => {
          rig.values.model = { trackId: sceneProps.track?.current?.id ?? null, inactive: !!sceneProps.inactive }
          return <BoxMesh name="model" color={MODEL} scale={sceneProps.scale} inactive={sceneProps.inactive} />
        }}
      </TunneledScrollScene>
    </UseCanvas>
  )
}

// ---------------------------------------------------------------------------
// Page side

type SlotProps = { id: string; top: number; left: number; width: number; height: number; href?: string }

function slotStyle({ top, left, width, height }: SlotProps): React.CSSProperties {
  return { position: 'absolute', top, left, width, height, outline: '1px dashed gray' }
}

function HeroSlot(props: SlotProps) {
  const el = useRef<HTMLDivElement>(null!)
  const { transitionState } = usePageTransition() as any
  return (
    <>
      <div ref={el} id={props.id} data-gl={HERO} data-href={props.href} style={slotStyle(props)} />
      <HeroImageScene track={el} transitionState={transitionState} />
    </>
  )
}

function ModelSlot(props: SlotProps) {
  const el = useRef<HTMLDivElement>(null!)
  return (
    <>
      <div ref={el} id={props.id} data-gl={MODEL} style={slotStyle(props)} />
      <ModelScene track={el} />
    </>
  )
}

function BoxSlot({ color, ...props }: SlotProps & { color: string }) {
  const el = useRef<HTMLDivElement>(null!)
  return (
    <div ref={el} id={props.id} data-gl={color} style={slotStyle(props)}>
      <UseCanvas>
        <ScrollScene track={el}>
          {(sceneProps: any) => <BoxMesh name={props.id} color={color} scale={sceneProps.scale} />}
        </ScrollScene>
      </UseCanvas>
    </div>
  )
}

function Page({ name, height, children }: { name: string; height: number; children: React.ReactNode }) {
  useMountLog('page-' + name)
  return (
    <div id={'page-' + name} style={{ position: 'relative', height }}>
      {children}
    </div>
  )
}

const pages: Record<string, () => React.ReactElement> = {
  home: () => (
    <Page name="home" height={3000}>
      <BoxSlot id="h0" color="#ff0000" top={150} left={700} width={240} height={160} />
      <BoxSlot id="h1" color="#00ff00" top={800} left={200} width={200} height={200} />
      <HeroSlot id="thumb" href="a" top={1500} left={100} width={300} height={200} />
    </Page>
  ),
  a: () => (
    <Page name="a" height={2600}>
      <HeroSlot id="hero-a" top={80} left={340} width={600} height={400} />
      <BoxSlot id="a0" color="#ff0000" top={700} left={800} width={200} height={150} />
      <ModelSlot id="model-a" top={1200} left={100} width={400} height={300} />
    </Page>
  ),
  b: () => (
    <Page name="b" height={2400}>
      <HeroSlot id="hero-b" top={120} left={100} width={500} height={300} />
      <ModelSlot id="model-b" top={460} left={700} width={300} height={240} />
    </Page>
  ),
  about: () => (
    <Page name="about" height={1500}>
      <BoxSlot id="about0" color="#00ff00" top={200} left={300} width={300} height={200} />
    </Page>
  ),
}

export default function Transitions() {
  const route = useControl('route', param('route', 'home'))
  const tick = useControl('tick', 0)
  const root = useRef<HTMLDivElement>(null!)
  const CurrentPage = pages[route]
  return (
    <div ref={root} id="event-root" data-tick={tick}>
      <TestCanvas scaleMultiplier={num('scale', 0.01)} eventSource={root} eventPrefix="client">
        {(globalChildren: React.ReactNode) => (
          <>
            {/* pre-rendered persistent meshes, no tracker until a page provides one */}
            <HeroImageScene />
            <ModelScene />
            {globalChildren}
          </>
        )}
      </TestCanvas>
      <TestScrollbar scrollRestoration="manual" />
      <ScrollToggler />
      <PreserveScroll route={route} />
      <TransitionWatcher />
      <PageTransitions
        pageName={'/' + route}
        detectAnimationEnd={false}
        detectTransitionEnd={false}
        timeout={{ appear: num('appear', 200), enter: num('enter', 300), exit: num('exit', 300) }}
      >
        <CurrentPage />
      </PageTransitions>
    </div>
  )
}
