// useTracker, useWindowSize, useScrollRig().reflow and useScrollbar from DOM components.
// Four elements side by side at the same scroll position, each tracked with different options.
// Param `canvas`: also mount a GlobalCanvas (adds the ResizeManager that reflows on body resize)
// Control `spacer`: px inserted above the tracked elements
import React, { useEffect, useRef } from 'react'
import { useTracker, useWindowSize, useScrollRig, useScrollbar } from '@14islands/r3f-scroll-rig'
import { TestCanvas, rig, bool, useControl } from '../harness'
import { TestScrollbar } from './basic'

const trackers: Record<string, any> = (rig.values.trackers = {})

function Tracked({ name, left, options }: { name: string; left: string; options?: any }) {
  const el = useRef<HTMLDivElement>(null!)
  const tracker = useTracker(el, options)
  trackers[name] = tracker
  return (
    <div
      ref={el}
      id={name}
      style={{ position: 'absolute', top: 0, left, width: '20%', height: 300, outline: '1px dashed gray' }}
    />
  )
}

function Hooks() {
  const size = useWindowSize()
  const { reflow, reflowCompleted, hasSmoothScrollbar, isCanvasAvailable } = useScrollRig()
  const { scroll, enabled, scrollTo } = useScrollbar()
  rig.values.windowSize = size
  rig.values.scrollRig = { reflowCompleted, hasSmoothScrollbar, isCanvasAvailable }
  rig.values.scrollbar = { scroll, enabled }
  rig.values.reflow = reflow
  rig.values.scrollTo = scrollTo
  return null
}

export default function Tracker() {
  const canvas = bool('canvas')
  const spacer = useControl('spacer', 0)
  useEffect(() => {
    if (!canvas) {
      const wait = setInterval(() => {
        if (rig.lenis()) {
          clearInterval(wait)
          rig.ready = true
        }
      }, 20)
      return () => clearInterval(wait)
    }
  }, [])
  return (
    <>
      {canvas && <TestCanvas />}
      <TestScrollbar />
      <Hooks />
      <div id="spacer" style={{ height: spacer }} />
      {/* padding, not margin: Chrome's scroll anchoring jumps to the top when the spacer changes
          whether a top margin collapses through the body */}
      <div style={{ paddingTop: 1500, paddingBottom: 2000 }}>
        <div style={{ position: 'relative', height: 300 }}>
          <Tracked name="target" left="2%" />
          <Tracked name="manual" left="27%" options={{ autoUpdate: false }} />
          <Tracked name="margin" left="52%" options={{ rootMargin: '0px 0px 300px 0px' }} />
          <Tracked name="threshold" left="77%" options={{ threshold: 1 }} />
        </div>
      </div>
    </>
  )
}
