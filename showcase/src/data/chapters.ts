import type { ImageId } from './images'

export type Theme = 'light' | 'dark'

export type Chapter = {
  path: string
  number: string
  title: string
  kicker: string
  summary: string
  features: string[]
  image: ImageId
  theme: Theme
}

export const chapters: Chapter[] = [
  {
    path: '/tracking',
    number: '01',
    title: 'Tracking',
    kicker: 'ScrollScene · useTracker',
    summary: 'A DOM element is the proxy. The canvas draws a mesh in its place, in step with the scrollbar.',
    features: ['ScrollScene', 'scrollState', 'inViewportMargin', 'hideOffscreen', 'useTracker', 'debug'],
    image: 'arch-lines',
    theme: 'light',
  },
  {
    path: '/materials',
    number: '02',
    title: 'Materials',
    kicker: 'useImageAsTexture · Shaders',
    summary: 'Images load in the DOM first. The same bytes become textures for shaders that react to scroll.',
    features: ['useImageAsTexture', 'srcset', 'styles.hiddenWhenSmooth', 'ParallaxScrollScene', 'WebGLText'],
    image: 'vase-grey',
    theme: 'light',
  },
  {
    path: '/viewports',
    number: '03',
    title: 'Viewports',
    kicker: 'ViewportScrollScene',
    summary: 'Each element gets its own scene, camera and lights, rendered into its own rectangle of the canvas.',
    features: ['ViewportScrollScene', 'camera', 'orthographic', 'margin', 'hud', 'pointer events'],
    image: 'mountain-fog',
    theme: 'dark',
  },
  {
    path: '/motion',
    number: '04',
    title: 'Motion',
    kicker: 'SmoothScrollbar · Sticky',
    summary: 'Lenis animates the real scrollbar. Velocity, direction and progress drive everything else.',
    features: ['SmoothScrollbar', 'useScrollbar', 'scrollTo', 'onScroll', 'StickyScrollScene'],
    image: 'blacksand-fog',
    theme: 'light',
  },
  {
    path: '/rendering',
    number: '05',
    title: 'Rendering',
    kicker: 'Render loop · Post · Tunnels',
    summary: 'One canvas, rendered on demand, finished in a post pass. Props tunnel from the page to the scene.',
    features: ['frameloop="demand"', 'globalRender', 'EffectComposer', 'UseCanvas', 'useCanvas', 'id + dispose'],
    image: 'axel-towers',
    theme: 'light',
  },
  {
    path: '/loading',
    number: '06',
    title: 'Loading',
    kicker: 'PreloadAssets · usePreloader',
    summary: 'A manifest, a ready signal and byte-weighted progress. Deferred assets wait their turn.',
    features: ['PreloadAssets', 'usePreloader', 'useAsset', 'loadDeferred', 'compileScene', 'assetsReady'],
    image: 'pine-mist',
    theme: 'light',
  },
]

export const chapterByPath = (path: string) => chapters.find((c) => c.path === path)

export const nextChapter = (path: string) => {
  const i = chapters.findIndex((c) => c.path === path)
  return i === -1 || i === chapters.length - 1 ? null : chapters[i + 1]
}

export const themeOf = (path: string): Theme => chapterByPath(path)?.theme ?? 'light'
