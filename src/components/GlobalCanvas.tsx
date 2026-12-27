import React, { CSSProperties, ReactNode, startTransition, useCallback, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'

import { useLayoutEffect } from '../hooks/useIsomorphicLayoutEffect'
import { useCanvasStore } from '../store'
import { ResizeManager } from './ResizeManager'
import { PerspectiveCamera } from './PerspectiveCamera'
import { OrthographicCamera } from './OrthographicCamera'

import { GlobalChildren } from './GlobalChildren'
import { GlobalRenderer } from './GlobalRenderer'
import { ScrollbarFrameloop } from './ScrollbarFrameloop'
import { CanvasPosition } from './CanvasPosition'
import { ContextLoss } from './ContextLoss'
import { CanvasErrorBoundary } from './CanvasErrorBoundary'

import { config } from '../config'
import { version } from '../../package.json'

// R3F 8 calls this type Props, R3F 9 CanvasProps
type CanvasProps = React.ComponentProps<typeof Canvas>

interface IGlobalCanvas extends Omit<CanvasProps, 'children'> {
  children?: ReactNode | ((globalChildren: ReactNode) => ReactNode)
  as?: any
  orthographic?: boolean
  onError?: (props: any) => void
  camera?: any
  // state
  debug?: boolean
  scaleMultiplier?: number
  globalRender?: boolean
  globalPriority?: number
  globalClearDepth?: boolean
  /**
   * Makes the canvas part of the page, so meshes stay on their elements during native scrolling. "touch": on touch
   * devices only, with an `overscan` of 0.25 unless it's set
   */
  scrollWithPage?: boolean | 'touch'
  overscan?: number
}

const TOUCH_OVERSCAN = 0.25

/**
 * `scrollWithPage="touch"`: the server doesn't know the device, so the first render is the one for a mouse. The layout
 * effect corrects it before the browser paints, and before R3F has a WebGL context to draw with.
 * Only asked once: a mouse that's connected to a tablet later must not move the canvas in the middle of a scroll.
 */
function useTouchDevice() {
  const [touch, setTouch] = useState(false)
  useLayoutEffect(() => setTouch(window.matchMedia('(pointer: coarse)').matches), [])
  return touch
}

// The clipping parent covers the whole page: a canvas at the end of the page can't make the page longer.
// `hidden` would turn it into a scroll container, and the canvas would stick to that instead of the window. Browsers
// without `clip` (Safari 15) get it anyway: there the canvas moves with the page but isn't held in between frames.
const CLIP_STYLE: CSSProperties = {
  position: 'absolute',
  inset: 0,
  minHeight: '100svh',
  overflow: typeof CSS !== 'undefined' && CSS.supports && !CSS.supports('overflow', 'clip') ? 'hidden' : 'clip',
  pointerEvents: 'none',
}

// Default canvas styles. Overscan grows the canvas above and below the viewport by the same amount: its center stays
// at the center of the viewport, so scenes don't need to know about it.
function canvasStyle(style: CSSProperties = {}, scrollWithPage: boolean, overscan: number): CSSProperties {
  // use 100vh to avoid resize on iOS when url bar goes away
  const { height = '100vh', top = 0, left = 0, right = 0, ...rest } = style
  const px = (value: string | number) => (typeof value === 'number' ? `${value}px` : value)
  return {
    position: scrollWithPage ? 'sticky' : 'fixed',
    top: overscan ? `calc(${px(top)} - ${px(height)} * ${overscan})` : top,
    // the rail has them with `scrollWithPage`
    ...(scrollWithPage ? {} : { left, right }),
    height: overscan ? `calc(${px(height)} * ${1 + 2 * overscan})` : height,
    ...rest,
  }
}

// `gl` can be a function that makes the renderer (`WebGPURenderer`), or a renderer. Default options are for neither
const makesRenderer = (gl: any) => typeof gl === 'function' || typeof gl?.render === 'function'

// The canvas is sticky inside of the rail. CanvasPosition sets its top and height.
const railStyle = ({ left = 0, right = 0 }: CSSProperties = {}): CSSProperties => ({
  position: 'absolute',
  left,
  right,
})

const GlobalCanvasImpl = ({
  children,
  as = Canvas,
  gl,
  style,
  orthographic,
  camera,
  debug,
  scaleMultiplier = config.DEFAULT_SCALE_MULTIPLIER,
  globalRender = true,
  globalPriority = config.PRIORITY_GLOBAL,
  globalClearDepth = false,
  scrollWithPage: scrollWithPageProp = false,
  overscan: overscanProp,
  ...props
}: Omit<IGlobalCanvas, 'onError'>) => {
  const touchDevice = useTouchDevice()
  const onlyTouch = scrollWithPageProp === 'touch'
  const scrollWithPage = scrollWithPageProp === 'touch' ? touchDevice : scrollWithPageProp
  // a fixed canvas has no use for the overscan of the touch version
  const overscan = onlyTouch ? (touchDevice ? (overscanProp ?? TOUCH_OVERSCAN) : 0) : (overscanProp ?? 0)

  const useGlobalRenderer = useCanvasStore((state) => state.globalRender)

  // enable debug mode
  useLayoutEffect(() => {
    if (typeof window !== 'undefined') {
      // @ts-ignore
      window.__r3f_scroll_rig = version
    }

    // show debug statements (also with ?debug in the URL)
    if (debug || new URLSearchParams(window.location.search).has('debug')) {
      useCanvasStore.setState({ debug: true })
      console.info('@14islands/r3f-scroll-rig@' + version)
    }
  }, [debug])

  // update state
  useLayoutEffect(() => {
    // update as transition so we don't interrupt active suspenses
    startTransition(() => {
      useCanvasStore.setState({
        scaleMultiplier,
        globalRender,
        globalPriority,
        globalClearDepth,
      })
    })
  }, [scaleMultiplier, globalPriority, globalRender, globalClearDepth])

  // before the canvas is measured
  useLayoutEffect(() => {
    config.overscan = overscan
    return () => {
      config.overscan = 0
    }
  }, [overscan])

  // the clipping parent is positioned on the page, not on the first screen of it
  useLayoutEffect(() => {
    if (!scrollWithPage || getComputedStyle(document.body).position !== 'static') return
    document.body.style.position = 'relative'
    return () => {
      document.body.style.position = ''
    }
  }, [scrollWithPage])

  const clip = useRef<HTMLDivElement>(null)
  const element = useCallback(() => clip.current?.firstElementChild?.firstElementChild as HTMLElement | null, [])

  const As = as

  const canvas = (
    <As
      id="ScrollRig-canvas"
      // use our own default camera
      camera={{
        manual: true,
      }}
      // Some sane defaults
      gl={
        makesRenderer(gl)
          ? gl
          : {
              // https://blog.tojicode.com/2013/12/failifmajorperformancecaveat-with-great.html
              failIfMajorPerformanceCaveat: true, // skip webgl if slow device
              ...gl,
            }
      }
      resize={{ scroll: false, debounce: 0 }}
      // default styles
      style={canvasStyle(style, scrollWithPage, overscan)}
      // allow to override anything of the above
      {...props}
    >
      {/* @ts-ignore */}
      {!orthographic && <PerspectiveCamera manual makeDefault {...camera} />}
      {/* @ts-ignore */}
      {orthographic && <OrthographicCamera manual makeDefault {...camera} />}

      {useGlobalRenderer && <GlobalRenderer />}

      {typeof children === 'function' ? children(<GlobalChildren />) : <GlobalChildren>{children}</GlobalChildren>}

      <ResizeManager />
      <ScrollbarFrameloop />
      <CanvasPosition
        element={element}
        scrollWithPage={scrollWithPage}
        overscan={overscan}
        eventPrefix={props.eventPrefix}
      />
      <ContextLoss />
    </As>
  )

  // always the same parents: `scrollWithPage` can change while the canvas is mounted
  return (
    <div ref={clip} className="ScrollRig-canvasClip" style={scrollWithPage ? CLIP_STYLE : { display: 'contents' }}>
      <div style={scrollWithPage ? railStyle(style) : { display: 'contents' }}>{canvas}</div>
    </div>
  )
}

export const GlobalCanvas = ({ children, onError, ...props }: IGlobalCanvas) => {
  useLayoutEffect(() => {
    document.documentElement.classList.add('js-has-global-canvas')
    useCanvasStore.setState({ isCanvasAvailable: true })
    return () => {
      // without a canvas nothing runs the R3F frameloop: SmoothScrollbar must go back to its own
      document.documentElement.classList.remove('js-has-global-canvas')
      useCanvasStore.setState({ isCanvasAvailable: false })
    }
  }, [])

  return (
    // @ts-ignore
    <CanvasErrorBoundary
      onError={(err: any) => {
        onError && onError(err)
        useCanvasStore.setState({ isCanvasAvailable: false }) /* WebGL failed to init */
        document.documentElement.classList.remove('js-has-global-canvas')
        document.documentElement.classList.add('js-global-canvas-error')
      }}
    >
      <GlobalCanvasImpl {...props}>{children}</GlobalCanvasImpl>
      <noscript>
        <style>
          {`
          .ScrollRig-visibilityHidden,
          .ScrollRig-transparentColor {
            visibility: unset;
            color: unset;
          }
          `}
        </style>
      </noscript>
    </CanvasErrorBoundary>
  )
}
