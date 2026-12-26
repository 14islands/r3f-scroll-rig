import './styles/index.css'

// Components
export { GlobalCanvas } from './components/GlobalCanvas'
export { type ScrollSceneChildProps, ScrollScene } from './components/ScrollScene'
export { type ViewportScrollSceneChildProps, ViewportScrollScene } from './components/ViewportScrollScene'
export { UseCanvas } from './components/UseCanvas'
export { holdCanvas, type HoldRange } from './holdCanvas'

// Hooks
export { useScrollRig } from './hooks/useScrollRig'
export { useCanvas } from './hooks/useCanvas'
export { useScrollbar } from './scrollbar/useScrollbar'
export { useTracker } from './hooks/useTracker'
export { useStickyScene } from './hooks/useStickyScene'
export { useWindowSize } from './hooks/useWindowSize'

// Utils hooks
export { useImageAsTexture } from './hooks/useImageAsTexture'

// Asset preloader
export { PreloadAssets, loadDeferred, compileScene, type PreloadAssetsProps, type AssetEntry } from './preloader/PreloadAssets'
export { useAsset } from './preloader/useAsset'
export { recordAssets, assetReport, type AssetReport, type RecordedLoad } from './preloader/recorder'
export {
  usePreloader,
  assetsReady,
  type PreloaderState,
  type AssetState,
  type AssetError,
  type AssetType,
  type AssetGroup,
} from './preloader/store'

// Scrollbar
export { default as SmoothScrollbar } from './components/R3FSmoothScrollbar'

// CSS class names for hiding stuff
// Matching css styles can be imported from @14islands/r3f-scrollr-rig/css
export const styles = {
  hidden: 'ScrollRig-visibilityHidden',
  hiddenWhenSmooth: 'ScrollRig-visibilityHidden ScrollRig-hiddenIfSmooth',
  transparentColor: 'ScrollRig-transparentColor',
  transparentColorWhenSmooth: 'ScrollRig-transparentColor ScrollRig-hiddenIfSmooth',
}

// Private-ish
// ----------------------------------
export { useCanvasStore } from './store'

// Types
export type { ScrollState, Tracker, StickyTracker, StickySceneOptions } from './hooks/useTrackerTypes'
