// A page with its own scrollbar, and a box inside the page that has another one (a chat, a modal).
// Params:
//   noCanvas      start without a GlobalCanvas (control `canvas`)
//   noBox         start without the box (control `box`)
//   boxNoGlobal   updateGlobalState={false} on the box' scrollbar
// Controls: canvas, box, enabled (both scrollbars)
import React, { useEffect, useRef, useState } from 'react'
import { SmoothScrollbar, UseCanvas, ScrollScene, useScrollbar } from '@14islands/r3f-scroll-rig'
import { TestCanvas, BoxMesh, rig, useControl, useMountLog, bool } from '../harness'

function Content({ name, height }: { name: string; height: number }) {
  useMountLog(name)
  return <div style={{ height }}>{name}</div>
}

function Box({ enabled }: { enabled: boolean }) {
  const wrapper = useRef<HTMLDivElement>(null)
  // like an app that waits for the element: the scrollbar mounts after the one of the page
  const [content, setContent] = useState<HTMLDivElement | null>(null)
  return (
    <div
      ref={wrapper}
      id="box"
      style={{ position: 'fixed', right: 0, top: 0, width: 400, height: 400, overflow: 'auto', background: '#ddd' }}
    >
      <div ref={setContent}>
        {wrapper.current && content && (
          <SmoothScrollbar
            enabled={enabled}
            updateGlobalState={!bool('boxNoGlobal')}
            config={{ wrapper: wrapper.current, content }}
          >
            {() => <Content name="box-content" height={2000} />}
          </SmoothScrollbar>
        )}
      </div>
    </div>
  )
}

function Tracked() {
  const el = useRef<HTMLDivElement>(null!)
  return (
    <div ref={el} id="tracked" data-gl="#ff00ff" style={{ margin: '500px 100px', width: 300, height: 200 }}>
      <UseCanvas>
        <ScrollScene track={el}>{(props: any) => <BoxMesh name="tracked" color="#ff00ff" {...props} />}</ScrollScene>
      </UseCanvas>
    </div>
  )
}

function Probe() {
  const { enabled, scroll, scrollTo } = useScrollbar()
  rig.values.scrollbar = { enabled, scroll, scrollTo }
  return null
}

export default function Scrollbars() {
  const canvas = useControl('canvas', !bool('noCanvas'))
  const box = useControl('box', !bool('noBox'))
  const enabled = useControl('enabled', true)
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
  return (
    <>
      {canvas && <TestCanvas />}
      <Probe />
      <main>
        {box && <Box enabled={enabled} />}
        <Tracked />
        <SmoothScrollbar enabled={enabled}>{() => <Content name="page-content" height={3000} />}</SmoothScrollbar>
      </main>
    </>
  )
}
