// Uses only the `/scrollbar` entry: smooth scrolling and DOM tracking without three.js or R3F.
import React, { useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { SmoothScrollbar, useScrollbar, useTracker } from '@14islands/r3f-scroll-rig/scrollbar'

import { rig } from './harness-core'

function Tracked() {
  const el = useRef<HTMLDivElement>(null!)
  const tracker = useTracker(el)
  const { __lenis, scrollTo, enabled } = useScrollbar()
  rig.values.tracker = tracker
  rig.values.scrollbar = { enabled }
  rig.values.scrollTo = scrollTo
  // typed call with Lenis options: `tsc -p test/e2e` fails if the store types scrollTo with one argument
  rig.values.scrollToTarget = () => scrollTo('#target', { offset: -100, immediate: true })
  rig.lenis = () => __lenis
  useEffect(() => {
    if (__lenis) rig.ready = true
  }, [__lenis])
  return <div ref={el} id="target" style={{ height: 300, margin: '1500px 10% 2000px', outline: '1px dashed red' }} />
}

function App() {
  return (
    <>
      <SmoothScrollbar onScroll={() => rig.count('onScroll')} />
      <Tracked />
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
