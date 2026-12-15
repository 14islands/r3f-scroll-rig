// N tracked boxes, each with a solid color plane on the GlobalCanvas.
// Most specs run against this page with different URL params / controls.
//
// URL params:
//   n=12              number of boxes
//   ortho             orthographic camera
//   scale=1           scaleMultiplier
//   fov=50 | camz=N   perspective camera overrides
//   frameloop=demand  R3F frameloop
//   native            SmoothScrollbar enabled={false}
//   horizontal        horizontal layout and scrollbar
//   container         scrollInContainer
//   scissor           ScrollScene scissor mode
//   showOffscreen     hideOffscreen={false}
//   globalRender=0    GlobalCanvas globalRender={false}
//   lerp, wheelMultiplier   Lenis config (passed as a frozen object)
//   keepPointer       disablePointerOnScroll={false}
//   noGlobal          updateGlobalState={false}
//   restoration       scrollRestoration value
//   debug             GlobalCanvas debug
//   spacer=N          initial px above the boxes
//   noCanvas          start without the GlobalCanvas
//   scrollbarChildren render function child on SmoothScrollbar
//   frameMs=N         every R3F frame takes at least N ms (busy loop), like a slow device
// Controls:
//   canvas, scrollbar (mounted), enabled, locked, spacer (px above the boxes)
import React, { useMemo, useRef, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import { SmoothScrollbar, UseCanvas, ScrollScene } from '@14islands/r3f-scroll-rig'
import { TestCanvas, BoxMesh, COLORS, invert, rig, param, num, bool, params, useControl } from '../harness'

export function boxStyle(i: number, horizontal: boolean): React.CSSProperties {
  if (horizontal) {
    return {
      flex: 'none',
      width: 150 + (i % 4) * 30,
      height: ['30vh', '45vh', '22vh'][i % 3],
      marginLeft: i === 0 ? 120 : 260,
      alignSelf: ['flex-start', 'center', 'flex-end'][i % 3],
      marginTop: i % 3 === 0 ? 60 : 0,
      marginBottom: i % 3 === 2 ? 60 : 0,
    }
  }
  return {
    width: ['22vw', '30vw', '18vw'][i % 3],
    height: 150 + (i % 4) * 30,
    marginLeft: ['8%', '38%', '62%'][i % 3],
    marginTop: i === 0 ? 120 : 260,
  }
}

export function Box({
  i,
  horizontal = false,
  invertColors = false,
}: {
  i: number
  horizontal?: boolean
  invertColors?: boolean
}) {
  const el = useRef<HTMLDivElement>(null!)
  const color = COLORS[i % COLORS.length]
  return (
    <div
      ref={el}
      id={`box${i}`}
      className="box"
      data-gl={invertColors ? invert(color) : color}
      style={{ ...boxStyle(i, horizontal), outline: `1px dashed ${color}`, boxSizing: 'border-box' }}
    >
      <UseCanvas>
        <ScrollScene track={el} scissor={bool('scissor')} hideOffscreen={!bool('showOffscreen')}>
          {(props) => <BoxMesh name={`box${i}`} color={color} {...props} />}
        </ScrollScene>
      </UseCanvas>
    </div>
  )
}

export function Boxes({ horizontal = false, invertColors = false }) {
  const n = num('n', 12)
  const spacer = useControl('spacer', num('spacer', 0))
  return (
    <main
      id="content"
      style={
        horizontal
          ? { display: 'flex', width: 'max-content', height: '100vh', paddingRight: 200, boxSizing: 'border-box' }
          : { paddingBottom: 400 }
      }
    >
      <div id="spacer" style={horizontal ? { width: spacer, flex: 'none' } : { height: spacer }} />
      {Array.from({ length: n }, (_, i) => (
        <Box key={i} i={i} horizontal={horizontal} invertColors={invertColors} />
      ))}
    </main>
  )
}

export function lenisConfig() {
  const config: Record<string, number> = {}
  if (params.has('lerp')) config.lerp = num('lerp')
  if (params.has('wheelMultiplier')) config.wheelMultiplier = num('wheelMultiplier')
  // frozen: the rig must not mutate the config prop
  return Object.freeze(config)
}

export function TestScrollbar(props: Record<string, any>) {
  const ref = useRef<any>(null)
  const enabled = useControl('enabled', !bool('native'))
  const locked = useControl('locked', false)
  const config = useMemo(lenisConfig, [])
  useEffect(() => {
    rig.values.scrollbarRef = ref
  }, [])
  return (
    <SmoothScrollbar
      ref={ref}
      enabled={enabled}
      locked={locked}
      horizontal={bool('horizontal')}
      scrollInContainer={bool('container')}
      disablePointerOnScroll={!bool('keepPointer')}
      updateGlobalState={!bool('noGlobal')}
      scrollRestoration={param('restoration', 'auto') as ScrollRestoration}
      config={config}
      onScroll={(data) => {
        rig.count('onScroll')
        rig.values.lastOnScroll = { ...data }
      }}
      {...props}
    >
      {bool('scrollbarChildren')
        ? (childProps: any) => <div id="scrollbar-child" data-props={JSON.stringify(childProps)} />
        : undefined}
    </SmoothScrollbar>
  )
}

export function testCamera() {
  if (params.has('fov')) return { fov: num('fov') }
  if (params.has('camz')) return { position: [0, 0, num('camz')] }
  return undefined
}

// Blocks the main thread in every frame, so frames take at least `ms`
function SlowFrames({ ms }: { ms: number }) {
  useFrame(() => {
    const end = performance.now() + ms
    while (performance.now() < end) {}
  })
  return null
}

export default function Basic() {
  useEffect(() => {
    // pages without a canvas are ready once Lenis exists
    if (!bool('noCanvas')) return
    const wait = setInterval(() => {
      if (!rig.lenis()) return
      clearInterval(wait)
      rig.ready = true
    }, 20)
    return () => clearInterval(wait)
  }, [])
  const showCanvas = useControl('canvas', !bool('noCanvas'))
  const showScrollbar = useControl('scrollbar', true)
  const horizontal = bool('horizontal')
  return (
    <>
      {showCanvas && (
        <TestCanvas
          orthographic={bool('ortho')}
          scaleMultiplier={num('scale', 1)}
          camera={testCamera()}
          debug={bool('debug')}
          globalRender={bool('globalRender', true)}
        >
          {num('frameMs') ? <SlowFrames ms={num('frameMs')} /> : null}
        </TestCanvas>
      )}
      {showScrollbar && <TestScrollbar />}
      <Boxes horizontal={horizontal} />
    </>
  )
}
