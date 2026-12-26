// Native (touch) scrolling: the compositor moves the page before the main thread draws the meshes.
// Every box has its left half painted by the DOM and its right half by a tracked mesh, so a screenshot of the page shows
// how far they are apart. Tests read screenshots, not the drawing buffer: only the compositor knows where things are.
//
// URL params: page (scrollWithPage), page=touch, overscan=N, frameMs=N, n=N
//             bare: no SmoothScrollbar, native: it's disabled, background: something that stands still in the canvas
//             sticky: starts with a sticky section, hold: with holdCanvas() for it, hold=hook: with useStickyScene()
// Controls: page, everywhere (holdCanvas(true))
import React, { useEffect, useLayoutEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  holdCanvas,
  ScrollScene,
  useCanvasStore,
  useScrollRig,
  useStickyScene,
  UseCanvas,
  useWindowSize,
  ViewportScrollScene,
} from '@14islands/r3f-scroll-rig'
import { TestCanvas, BoxMesh, bool, num, pageParam, param, rig, useControl } from '../harness'
import { TestScrollbar } from './basic'

function SlowFrames({ ms }: { ms: number }) {
  useFrame(() => {
    const end = performance.now() + ms
    while (performance.now() < end) {}
  })
  return null
}

function Row({ i }: { i: number }) {
  const el = useRef<HTMLDivElement>(null!)
  // every third box is drawn by a viewport: both ways of drawing have to line up
  const viewport = i % 3 === 2
  return (
    <div style={{ display: 'flex', height: 120, marginTop: i ? 180 : 60, marginLeft: 40, width: 240 }}>
      <div style={{ width: 120, background: '#00ff00' }} />
      <div ref={el} id={`row${i}`} data-gl="#ff0000" style={{ width: 120 }}>
        <UseCanvas>
          {viewport ? (
            <ViewportScrollScene track={el} hud>
              {(props) => <BoxMesh name={`row${i}`} color="#ff0000" scale={props.scale} />}
            </ViewportScrollScene>
          ) : (
            <ScrollScene track={el}>
              {(props) => (
                <group onClick={() => rig.event('click', { i })}>
                  <BoxMesh name={`row${i}`} color="#ff0000" scale={props.scale} />
                </group>
              )}
            </ScrollScene>
          )}
        </UseCanvas>
      </div>
    </div>
  )
}

// A screen that holds still for 1500px. Its mesh follows the scroll position the canvas is drawn for
const STICKY = { start: 600, end: 2100 }
function StickySection() {
  const el = useRef<HTMLDivElement>(null!)
  useStickyScene(el, { hold: param('hold') === 'hook' })
  useLayoutEffect(() => {
    if (!bool('hold') || param('hold') === 'hook') return
    holdCanvas('sticky', STICKY)
    return () => holdCanvas('sticky', false)
  }, [])
  return (
    <>
      <div style={{ height: STICKY.start }} />
      <div style={{ height: `calc(100svh + ${STICKY.end - STICKY.start}px)` }}>
        <div ref={el} style={{ position: 'sticky', top: 0, height: '100svh' }}>
          <div style={{ position: 'absolute', left: 40, top: 200, width: 120, height: 240, background: '#00ff00' }} />
        </div>
      </div>
    </>
  )
}
function StickyMesh() {
  const mesh = useRef<any>(null!)
  const size = useWindowSize()
  const { requestRender } = useScrollRig()
  const width = useThree((s) => s.size.width)
  useFrame(() => {
    const y = useCanvasStore.getState().scroll.y
    const top = y < STICKY.start ? STICKY.start - y : Math.min(0, STICKY.end - y)
    mesh.current.position.set(40 + 120 + 60 - width / 2, size.height / 2 - top - 200 - 120, 0)
    requestRender()
  })
  return (
    <group ref={mesh}>
      <BoxMesh name="sticky" color="#ff0000" scale={[120, 240, 1] as any} />
    </group>
  )
}

// A box at the same place on screen, whatever the page does
function Background() {
  const size = useWindowSize()
  return (
    <group position={[340 - size.width / 2, size.height / 2 - 350, 0]}>
      <BoxMesh name="background" color="#0000ff" scale={[60, 200, 1] as any} />
    </group>
  )
}

export default function Touch() {
  const root = useRef<HTMLDivElement>(null!)
  const page = useControl('page', pageParam())
  const everywhere = useControl('everywhere', false)
  useEffect(() => holdCanvas('everywhere', everywhere), [everywhere])
  return (
    <div ref={root}>
      <TestCanvas eventSource={root} eventPrefix="client" scrollWithPage={page}>
        {num('frameMs') ? <SlowFrames ms={num('frameMs')} /> : null}
        {bool('sticky') ? <StickyMesh /> : null}
        {bool('background') ? <Background /> : null}
      </TestCanvas>
      {bool('bare') ? null : <TestScrollbar />}
      <div id="content" style={{ position: 'relative', zIndex: 1, paddingBottom: 200 }}>
        {bool('sticky') ? <StickySection /> : null}
        {Array.from({ length: num('n', 24) }, (_, i) => (
          <Row key={i} i={i} />
        ))}
      </div>
    </div>
  )
}
