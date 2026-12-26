// `position: sticky` elements in different layouts, tracked by StickyScrollScene or useStickyScene.
//
// URL params:
//   layout=full|box|heading|padded|absolute|percent|classed|inside|short|static
//   via=scene      StickyScrollScene
//   via=meshes     two elements of the section, each with useStickyScene and a ScrollScene
//   via=viewport   useStickyScene and a ViewportScrollScene with its own camera
//   fill           fillViewport on StickyScrollScene
//   noHold         hold={false}
//   frameMs=N      slow frames
// Controls: section (mounted), extra (px of content above the section)
import React, { CSSProperties, useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  ScrollScene,
  UseCanvas,
  ViewportScrollScene,
  useStickyScene,
  type StickyTracker,
} from '@14islands/r3f-scroll-rig'
import { StickyScrollScene } from '@14islands/r3f-scroll-rig/powerups'
import { TestCanvas, BoxMesh, bool, num, param, rig, useControl } from '../harness'
import { TestScrollbar } from './basic'

type Layout = { area?: CSSProperties; sticky?: CSSProperties; before?: number; inside?: boolean; className?: string }

const LAYOUTS: Record<string, Layout> = {
  // the usual one: a full screen, and something in it
  full: { area: { height: 'calc(100svh + 1500px)' }, sticky: { top: 0, height: '100svh' }, inside: true },
  box: { sticky: { top: 100, height: 200, width: 300, marginLeft: 40 } },
  heading: { before: 300, sticky: { top: 50, height: 200, width: 300 } },
  padded: {
    area: { padding: '50px 20px 70px', border: '10px solid gray' },
    sticky: { top: 30, height: 200, width: 300, margin: '40px 0 60px' },
  },
  absolute: {
    area: { position: 'absolute', top: 500, left: 0, right: 0 },
    sticky: { top: 0, height: 200, width: 300 },
  },
  percent: { sticky: { top: '10%', height: 200, width: 300 } },
  classed: { className: 'classed-sticky' },
  short: { area: { height: 200 }, sticky: { top: 0, height: 200, width: 300 } },
  // a media query can turn it off
  static: { sticky: { position: 'static', height: 200, width: 300 } },
}
const layout = LAYOUTS[param('layout', 'full')]
const hold = bool('noHold') ? false : undefined

/** What the scene sees in its own useFrame, next to what the browser shows */
function Report({ name, sticky }: { name: string; sticky: StickyTracker }) {
  useFrame(() => {
    const { bounds, scrollState, position } = sticky
    rig.values[name] = { ...bounds, position: [...position], pinned: scrollState.pinned }
  })
  return null
}

function Tracked({ name, color, el }: { name: string; color: string; el: React.MutableRefObject<HTMLElement> }) {
  const sticky = useStickyScene(el, { hold })
  return (
    <>
      <Report name={name} sticky={sticky} />
      {param('via') === 'viewport' ? (
        <ViewportScrollScene track={el} tracker={sticky} hud camera={{ fov: 20 }}>
          {({ scale, scrollState }) => {
            rig.values.childState = scrollState
            return <BoxMesh name={name} color={color} scale={scale} />
          }}
        </ViewportScrollScene>
      ) : (
        <ScrollScene track={el} tracker={sticky}>
          {({ scale }) => <BoxMesh name={name} color={color} scale={scale} />}
        </ScrollScene>
      )}
    </>
  )
}

function StickyContent({ scale, parentScale, scrollState }: any) {
  useFrame(() => {
    rig.values.childState = { ...scrollState }
    rig.values.childScale = [...scale]
    rig.values.parentScale = [...parentScale]
  })
  return <BoxMesh name="first" color="#ff0000" scale={scale} />
}

function Section() {
  const first = useRef<HTMLDivElement>(null!)
  const second = useRef<HTMLDivElement>(null!)
  const { area, sticky, before, inside, className } = layout
  const via = param('via', 'scene')
  // left half: DOM (green), right half: the tracked element. Screenshots show how far they are apart
  const halves = (
    <div style={{ position: 'absolute', left: 40, top: 200, width: 240, height: 240 }}>
      <div style={{ width: 120, height: 240, background: '#00ff00' }} />
      <div
        ref={first}
        id="first"
        data-gl="#ff0000"
        style={{ position: 'absolute', left: 120, top: 0, width: 120, height: 240 }}
      />
      {via === 'meshes' && (
        <div
          ref={second}
          id="second"
          data-gl="#0000ff"
          style={{ position: 'absolute', left: 20, top: 300, width: 160, height: 60 }}
        />
      )}
    </div>
  )
  return (
    <div style={{ position: 'relative', height: param('layout') === 'absolute' ? 2500 : undefined }}>
      <div id="area" style={{ height: 1500, boxSizing: 'border-box', ...area }}>
        {before ? <div style={{ height: before }} /> : null}
        <div
          ref={inside ? undefined : first}
          id={inside ? 'full' : 'first'}
          data-gl={inside ? undefined : '#ff0000'}
          className={className}
          style={className ? undefined : { position: 'sticky', ...sticky }}
        >
          {inside && halves}
        </div>
      </div>
      <UseCanvas>
        {via === 'scene' ? (
          <StickyScrollScene track={first} fillViewport={bool('fill')} hold={hold}>
            {(props: any) => <StickyContent {...props} />}
          </StickyScrollScene>
        ) : (
          <>
            <Tracked name="first" color="#ff0000" el={first} />
            {via === 'meshes' && <Tracked name="second" color="#0000ff" el={second} />}
          </>
        )}
      </UseCanvas>
    </div>
  )
}

function SlowFrames({ ms }: { ms: number }) {
  useFrame(() => {
    const end = performance.now() + ms
    while (performance.now() < end) {}
  })
  return null
}

export default function Sticky() {
  const section = useControl('section', true)
  const extra = useControl('extra', 0)
  useEffect(() => {
    rig.values.childState = undefined
  }, [])
  return (
    <>
      <style>{`.classed-sticky { position: sticky !important; top: 80px !important; height: 200px; width: 300px }`}</style>
      <TestCanvas>{num('frameMs') ? <SlowFrames ms={num('frameMs')} /> : null}</TestCanvas>
      <TestScrollbar />
      <div id="content" style={{ position: 'relative', zIndex: 1, paddingBottom: 1500 }}>
        <div style={{ height: 600 }} />
        <div style={{ height: extra }} />
        {section && <Section />}
      </div>
    </>
  )
}
