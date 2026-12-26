import { useEffect, useRef, type ComponentType } from 'react'
import { SmoothScrollbar, useCanvasStore, useScrollbar } from '@14islands/r3f-scroll-rig'
import { PageTransitions } from '@14islands/react-page-transitions'

import { Canvas } from './canvas/Canvas'
import { Header } from './chrome/Header'
import { HUD } from './chrome/HUD'
import { GridOverlay } from './chrome/GridOverlay'
import { Loader } from './chrome/Loader'
import { TransitionController, TIMEOUT } from './transitions/TransitionController'
import { useRoute } from './router/router'
import { useUI } from './hooks/useUI'

import { IndexPage } from './pages/Index'
import { TrackingPage } from './pages/Tracking'
import { MaterialsPage } from './pages/Materials'
import { ViewportsPage } from './pages/Viewports'
import { MotionPage } from './pages/Motion'
import { RenderingPage } from './pages/Rendering'
import { LoadingPage } from './pages/Loading'
import { NotFoundPage } from './pages/NotFound'

const pages: Record<string, ComponentType> = {
  '/': IndexPage,
  '/tracking': TrackingPage,
  '/materials': MaterialsPage,
  '/viewports': ViewportsPage,
  '/motion': MotionPage,
  '/rendering': RenderingPage,
  '/loading': LoadingPage,
}

export function App() {
  const root = useRef<HTMLDivElement>(null)
  const route = useRoute()
  const enhanced = useUI((s) => s.enhanced)
  const proxies = useUI((s) => s.proxies)
  const Page = pages[route] ?? NotFoundPage

  // the canvas couldn't start (no WebGL, or a software renderer refused by failIfMajorPerformanceCaveat)
  const onCanvasError = () => useUI.setState({ enhanced: false })

  useEffect(() => {
    document.documentElement.classList.toggle('show-proxies', proxies)
  }, [proxies])

  // development only: lets browser tests jump without a velocity spike
  const { __lenis } = useScrollbar()
  // dev only: handles for scripted checks in the browser console
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __lenis, __store: useCanvasStore })
  }, [__lenis])

  return (
    // R3F listens for pointer events here: the canvas sits behind the page with pointer-events: none
    <div ref={root}>
      {enhanced && <Canvas eventSource={root} onError={onCanvasError} />}
      <SmoothScrollbar enabled={enhanced} scrollRestoration="manual" config={{ lerp: 0.09 }} />
      <Header />
      <main className="content">
        <PageTransitions pageName={route} timeout={TIMEOUT} detectAnimationEnd={false} detectTransitionEnd={false}>
          <Page />
        </PageTransitions>
      </main>
      <TransitionController />
      <HUD />
      <GridOverlay />
      <Loader />
    </div>
  )
}
