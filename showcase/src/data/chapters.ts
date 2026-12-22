import type { ImageId } from './images'
import type { Theme } from '../canvas/stage'

/**
 * A word with a second side. Same number of letters, all capitals: every letter pair becomes one solid that reads as
 * the first from the front and the second from the side. `em` is the width of the wider word at font-size 1em.
 */
export type WordPair = { front: string; side: string; em: number }
export const indexWord: WordPair = { front: 'DOM', side: 'GPU', em: 2.363 }
export const lostWord: WordPair = { front: 'LOST', side: 'BACK', em: 2.767 }

export type Chapter = {
  word: WordPair
  captions: [string, string] // what each side of the word stands for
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
    word: { front: 'DIV', side: 'BOX', em: 2.095 },
    captions: ['An element, placed by CSS', 'A mesh, in the same place'],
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
    word: { front: 'IMG', side: 'TEX', em: 1.933 },
    captions: ['The browser loads a photo', 'The same bytes, now a texture'],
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
    word: { front: 'FLAT', side: 'DEEP', em: 2.516 },
    captions: ['A rectangle on the page', 'A scene with its own camera'],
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
    word: { front: 'SLOW', side: 'FAST', em: 2.958 },
    captions: ['The scrollbar at rest', 'The same page, thrown'],
    number: '04',
    title: 'Motion',
    kicker: 'SmoothScrollbar · Sticky',
    summary: 'Lenis animates the real scrollbar. Everything on this page runs on its velocity and progress.',
    features: ['SmoothScrollbar', 'useScrollbar', 'scrollTo', 'onScroll', 'StickyScrollScene'],
    image: 'island-fog',
    theme: 'red',
  },
  {
    path: '/rendering',
    word: { front: 'IDLE', side: 'DRAW', em: 3.084 },
    captions: ['No frames while nothing moves', 'One frame per change'],
    number: '05',
    title: 'Rendering',
    kicker: 'Render loop · Post · Tunnels',
    summary: 'One canvas that draws on demand, with a post pass at the end. Props tunnel from the page to the scene.',
    features: ['frameloop="demand"', 'globalRender', 'EffectComposer', 'UseCanvas', 'useCanvas', 'id + dispose'],
    image: 'axel-towers',
    theme: 'dark',
  },
  {
    path: '/loading',
    word: { front: 'LOAD', side: 'DONE', em: 2.773 },
    captions: ['Bytes on their way', 'Textures on the GPU'],
    number: '06',
    title: 'Loading',
    kicker: 'PreloadAssets · usePreloader',
    summary: 'Critical assets hold the first screen until they are on the GPU. The rest load when you ask.',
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

export const wordOf = (path: string): WordPair => (path === '/' ? indexWord : (chapterByPath(path)?.word ?? lostWord))
