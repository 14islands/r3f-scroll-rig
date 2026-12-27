# ⚙️ API

<table>
  <tr>
    <td valign="top">
      <h2><a href="#components">Components</a></h2>
        <ul>
          <li><a href="#globalcanvas">GlobalCanvas</a></li>
          <li><a href="#smoothscrollbar">SmoothScrollbar</a></li>
          <li><a href="#usecanvas">UseCanvas</a></li>
          <li><a href="#scrollscene">ScrollScene</a></li>
          <li><a href="#viewportscrollscene">ViewportScrollScene</a></li>
          <li><a href="#preloadassets">PreloadAssets</a></li>
        </ul>
      <h2><a href="#powerups">Powerups</a></h2>
        <ul>
          <li><a href="#stickyscrollscene">StickyScrollScene</a></li>
          <li><a href="#parallaxscrollscene">ParallaxScrollScene</a></li>
          <li><a href="#webglimage">WebGLImage</a></li>
          <li><a href="#webgltext">WebGLText</a></li>
        </ul>
       <td valign="top">
       <h2> <a href="#hooks">Hooks</a></h2>
        <ul>
          <li><a href="#usescrollrig">useScrollRig</a></li>
          <li><a href="#usescrollbar">useScrollbar</a></li>
          <li><a href="#usetracker">useTracker</a></li>
          <li><a href="#usestickyscene">useStickyScene</a></li>
          <li><a href="#usecanvas-1">useCanvas</a></li>
          <li><a href="#usewindowsize">useWindowSize</a></li>
          <li><a href="#useimageastexture">useImageAsTexture</a></li>
          <li><a href="#usepreloader">usePreloader</a></li>
          <li><a href="#useasset">useAsset</a></li>
        </ul>
    </td>

  </tr>
</table>

## Components

### `<GlobalCanvas>`

This is the global canvas component that should stay mounted in between page loads.

#### Render Props

`GlobalCanvas` is just a thin wrapper around the default R3F `Canvas` and accepts all the same props.

```tsx
<GlobalCanvas
  children // R3F global child nodes
  debug?: boolean = false
  scaleMultiplier?: number = 1 // 1 pixel = 1 viewport unit
  globalRender?: boolean
  globalPriority?: number
  globalClearDepth?: boolean
  scrollWithPage?: boolean | 'touch' = false // keep meshes on their elements during native scrolling
  overscan?: number = 0 // draw past the top and bottom of the viewport, as a fraction of its height. 0.25 with "touch"
  onError?: (error) => void // WebGL failed to start
  // and all default R3F Canvas props
/>
```

**Note:** _the `GlobalCanvas` has a custom Perspective / Orthographic camera - don't override the camera unless you want full control. For the default `PerspectiveCamera`, you can either specify the `fov` or the `distance` and the other will be calculated to make sure we always match the size of DOM elements._

The following default styles are applied to the canvas:

```css
style={{
  position: 'fixed',
  top: 0,
  left: 0,
  right: 0,
  height: '100vh', // use 100vh to avoid resize on iOS when url bar goes away
  ...style,
}}
```

#### Pointer events

Pass an element around the page as `eventSource`. R3F listens there and turns pointer events off on the canvas, so links and meshes both react, with the canvas in front of the page or behind it:

```jsx
import { useRef } from 'react'
import { GlobalCanvas, SmoothScrollbar } from '@14islands/r3f-scroll-rig'

function Root({ children }) {
  const page = useRef(null)
  return (
    <>
      <GlobalCanvas eventSource={page} eventPrefix="client" />
      <SmoothScrollbar />
      <div ref={page}>{children}</div>
    </>
  )
}
```

Without it, the canvas catches the pointer itself. In front of the page it blocks your links. Behind the page, meshes get no events where the page covers them.

#### Touch and other native scrolling

`SmoothScrollbar` keeps the meshes in step with the page because it scrolls from JavaScript, in the frame that draws them. It leaves touch, keyboard and scrollbar dragging to the browser. The browser scrolls on its own thread: the page moves on screen first, and the canvas catches up a frame or more later. On a phone the meshes visibly trail behind the DOM.

`scrollWithPage` makes the canvas part of the page instead of fixing it to the window. After each frame it's placed at the scroll position the frame was drawn for. Whatever the browser scrolls until the next frame moves the canvas and the DOM together, so the meshes stay on their elements. Native momentum, the collapsing URL bar and pull-to-refresh keep working.

```jsx
const canvas = (
  <>
    <GlobalCanvas scrollWithPage="touch" />
    <SmoothScrollbar />
  </>
)
```

`"touch"` turns it on for devices whose main input is a finger (`pointer: coarse`), and draws an overscan of 0.25. The rig reads the device once, before the first frame. A page rendered on a server starts with a fixed canvas and gets its place while it hydrates. Your own `overscan` replaces the 0.25, and has no effect with a mouse. `true` and `false` set it for every device.

##### Which canvas on phones

It's off by default. What the canvas draws on a phone decides:

| The canvas draws | Use |
| --- | --- |
| Backgrounds, page transitions, anything that stands still on screen | The fixed canvas (default). The browser moves the page over it, and nothing has to match |
| Meshes in the place of elements: images, text, models in the layout | `scrollWithPage="touch"` |
| Both | `scrollWithPage="touch"`. Hold the canvas for pinned sections and transitions (see below), and make backgrounds with CSS, because details in them would shake |

Turning smooth scroll off on phones works with either canvas. Keep `SmoothScrollbar` mounted and pass `enabled={false}`: it reports the scroll position to the trackers, and requests the frames with `frameloop="demand"`. Without it, tracked meshes stay where they were when the page loaded. `hasSmoothScrollbar` is `false` then, so elements with `styles.hiddenWhenSmooth` show. Check `isCanvasAvailable` for scenes that should run anyway.

```jsx
// phones: native scroll, and a canvas that stands still behind the page
const canvas = (
  <>
    <GlobalCanvas frameloop="demand">
      <Background />
    </GlobalCanvas>
    <SmoothScrollbar enabled={!isTouch} />
  </>
)
```

##### With `scrollWithPage`

- A fast flick can move the canvas edge into view before the next frame. The overscan draws a part of the viewport height extra above and below. At 0.25 the canvas gets 50% more pixels to fill: lower `dpr` if you need to. Wheel scrolling doesn't need overscan.
- The canvas needs the whole page as its containing block. The rig sets `position: relative` on `<body>` if it's `static`. A positioned element between the canvas and the body has to cover the whole page.
- `position: sticky` elements stop moving in the middle of a scroll. [StickyScrollScene](#stickyscrollscene) and [useStickyScene](#usestickyscene) have the browser hold and release the canvas in the same moment. For anything else that stands still there's `holdCanvas()`.
- Don't switch `scrollWithPage` on and off while the page scrolls: the browser rebuilds the canvas layer, which shows as a blink.
- Anything that stands still on screen inside a scrolling section (a fixed background seen through moving openings) has the opposite problem: it's drawn into a canvas that moves, so it jumps in every frame. Let the browser hold it with `position: sticky` behind the canvas and cut transparent holes in the canvas.
- Give the page the same background color as the canvas. If a flick outruns the overscan, that's what shows.
- `useThree().size` is the size of the canvas, overscan included. Use `useWindowSize()` for the size of the viewport.
- For your own pointer handling, map to the canvas, not the window. The rig does this for `eventPrefix="client"`.

`holdCanvas(owner, range)` holds the canvas still. `owner` is any unique value.

```jsx
import { holdCanvas } from '@14islands/r3f-scroll-rig'

holdCanvas('transition', true) // everywhere, during a page transition
holdCanvas('transition', false) // lets go
holdCanvas('intro', { start: 0, end: 800 }) // between two scroll positions
```

Set a range before the page scrolls to it. With several ranges the closest one counts. Without `scrollWithPage` it does nothing.

The canvas needs `overflow: clip` for this (Safari 16). Older browsers still scroll it with the page, but a held scene can shake.

The alternative is Lenis' `syncTouch: true` (`<SmoothScrollbar config={{ syncTouch: true }} />`), which replaces native touch scrolling with a JavaScript imitation.

#### Rendering on demand

With `frameloop="demand"` the canvas draws a frame when somebody asks for one. The rig asks when the page scrolls, a tracked element moves, the props of a scene change or an asset arrives. Your own animations have to ask with `invalidate()`: in every `useFrame` while they run, and after a pointer event or a uniform you set yourself.

An animation library that runs in R3F's `addEffect` needs a detour. From there, `invalidate()` counts for the frame that's already being drawn (since R3F 8.17), so the animation stops partway until something else asks for a frame. `@react-spring/three` is one of them. Ask right after the current step:

```tsx
import { invalidate } from '@react-three/fiber'
import { useSpring } from '@react-spring/three'

const requestNextFrame = () => queueMicrotask(() => invalidate())

const { opacity } = useSpring({ opacity: visible ? 1 : 0, onChange: requestNextFrame })
```

#### Without WebGL

The page has to work when WebGL is missing, turned off or too slow. Import the CSS once, and hide elements that a mesh replaces with the classes in `styles`. They show again when the canvas fails.

```jsx
import '@14islands/r3f-scroll-rig/css'
import { styles, useScrollRig } from '@14islands/r3f-scroll-rig'
```

| Class | Hides the element | Shows it again when |
| --- | --- | --- |
| `styles.hidden` | `visibility: hidden` | the canvas fails |
| `styles.hiddenWhenSmooth` | `visibility: hidden` | the canvas fails, or `SmoothScrollbar` is disabled |
| `styles.transparentColor` | `color: transparent`, text stays selectable | the canvas fails |
| `styles.transparentColorWhenSmooth` | `color: transparent`, text stays selectable | the canvas fails, or `SmoothScrollbar` is disabled |

Render the WebGL part, and hide your own fallback, only when `isCanvasAvailable` from [useScrollRig](#usescrollrig) is true. Check `hasSmoothScrollbar` too if the scene should go away with `<SmoothScrollbar enabled={false} />`, for reduced motion for instance. It stays true when WebGL fails.

If you leave the `GlobalCanvas` out on purpose, for browsers without WebGPU or behind a switch, nothing failed and these classes keep hiding the elements. Show them with CSS:

```css
html:not(.js-has-global-canvas) .my-image {
  visibility: visible;
}
```

For your own CSS, `<html>` gets `js-has-global-canvas` or `js-global-canvas-error`, and `js-smooth-scrollbar-enabled` or `js-smooth-scrollbar-disabled`. The `onError` prop is called when WebGL fails to start.

WebGL that would be very slow counts as failed (`failIfMajorPerformanceCaveat`). That can include browsers without a GPU: pass `gl={{ failIfMajorPerformanceCaveat: false }}` to test in one.

A browser can take the WebGL context away later, mostly on phones with the page in the background. The rig shows the hidden elements until it's back, see [when the browser takes WebGL away](#when-the-browser-takes-webgl-away).

#### Children as render function

You can pass a render function as the single child to `GlobalCanvas` if you want full control over where the children from `UseCanvas`/`useCanvas` appear in the scene hierarchy.

This is for useful if you want to wrap the global children in a `Suspense` to prevent persistent meshes from being hidden while loading new assets.

```jsx
<GlobalCanvas>
  {(globalChildren) => (
    <>
      <MyPersistentBackground />
      <Suspense fallback={null}>{globalChildren}</Suspense>
    </>
  )}
</GlobalCanvas>
```

#### With WebGPU

Needs R3F 9 and three r171 or newer. Pass a function as `gl` that creates a `WebGPURenderer` and waits for it:

```jsx
import { GlobalCanvas } from '@14islands/r3f-scroll-rig'
import { WebGPURenderer } from 'three/webgpu'

async function createRenderer(props) {
  const renderer = new WebGPURenderer(props)
  await renderer.init()
  return renderer
}

export const Canvas = () => <GlobalCanvas gl={createRenderer} />
```

`ScrollScene`, `ViewportScrollScene`, the hooks and `frameloop="demand"` work the same. In a browser without WebGPU, three falls back to WebGL 2 by itself.

- `ShaderMaterial` and `onBeforeCompile` don't exist on this renderer, so `WebGLImage` from the powerups doesn't either. Use node materials and TSL from `three/tsl`.
- Pass-based post-processing (`postprocessing`, `@react-three/postprocessing`) is for `WebGLRenderer`. Use three's own node-based version with `globalRender={false}`.
- The rig clears the canvas once per frame, before the first scene is drawn.
- When the browser takes the GPU away, the page falls back to HTML like it does [with WebGL](#when-the-browser-takes-webgl-away). three doesn't recover from that, so it stays that way until the canvas mounts again.
- Compute passes run from a `useFrame` with a priority between 1 and 999: the rig has moved its scenes by then and hasn't drawn yet.

[`showcase-webgpu`](https://github.com/14islands/r3f-scroll-rig/tree/develop/showcase-webgpu) is a complete site on this renderer: a particle simulation that collides with the page's HTML.

#### When the browser takes WebGL away

Browsers can drop the WebGL context of a page, mostly on phones while the page is in the background. The rig treats that like a page without WebGL until the context is back:

- `isCanvasAvailable` from [useScrollRig](#usescrollrig) is `false`.
- `<html>` gets the class `js-global-canvas-error` and loses `js-has-global-canvas`, so elements hidden with the rig's `styles` show again.
- Children of `GlobalCanvas` stay mounted, and smooth scroll goes on.

When the context is back, all of it is reversed and a frame is drawn. three.js uploads geometries, textures and shaders again. Scenes you only render when `isCanvasAvailable` is true mount again, so an intro animation in one of them plays again. What you drew into your own render targets is gone: draw it again when `isCanvasAvailable` turns `true`.

To test it, run this in the console:

```js
const gl = document.querySelector('#ScrollRig-canvas canvas').getContext('webgl2')
const ext = gl.getExtension('WEBGL_lose_context')
ext.loseContext()
// and later
ext.restoreContext()
```

### `<SmoothScrollbar>`

The `SmoothScrollbar` component will animate `window.scrollY` smoothly. This allows us to match the speed of objects moving on the fixed GlobalCanvas.

Worth noting:

- it **does not** use JS to move the content using transforms
- we can use `position: sticky` etc 👌
- the component sets `pointer-events: none` on `document.documentElement` to avoid jank caused by hover states (optional, turn of using `disablePointerOnScroll={false}`)
- the R3F event loop is used to animate scroll
- `SmoothScrollbar` uses `lenis` internally. Make sure to read through their section on [considerations](https://github.com/darkroomengineering/lenis#considerations) when adding `SmoothScrollbar` to your project.
- supports horizontal scroll, adding `horizontal: true` will create a horizontal Lenis instance and will scroll the scene along the x axis.

```jsx
import { useRef } from 'react'
import { GlobalCanvas, SmoothScrollbar } from '@14islands/r3f-scroll-rig'

// _app.jsx
export default function App({ Component, pageProps }) {
  const page = useRef(null)
  return (
    <>
      <SmoothScrollbar />
      <GlobalCanvas eventSource={page} eventPrefix="client" />
      <div ref={page}>
        <Component {...pageProps} />
      </div>
    </>
  )
}
```

💡 You can either place the `SmoothScrollbar` in a persistent layout (Lenis will autmatically pick up changes to the document height when navigating). Or, you can place it inside each page in case you want some pages with smooth scrolling and some without.

#### Render Props

```tsx
<SmoothScrollbar
  scrollRestoration?: ScrollRestoration = "auto"
  enabled?: boolean = true // smooth scroll or not
  locked?: boolean = false // lock/disable scroll
  disablePointerOnScroll?: boolean = true
  horizontal?: boolean = false
  scrollInContainer?: boolean = false // scroll <body> instead of the window
  updateGlobalState?: boolean = true // take part in useScrollbar(), see "Several scrollbars"
  onScroll?: ({ scroll, limit, velocity, direction, progress }) => void
  config?: object  // lenis config options
/>
```

If you attach a ref to the SmoothScrollbar you will recieve an imperative handle with access to the Lenis instance and its functions.

#### Several scrollbars

A chat or a modal that scrolls on its own works with plain CSS (`overflow: auto`) and the element's own `scrollTo()` and `scroll` event. Meshes don't follow what's inside of it, so it doesn't need the rig.

Mount a second `SmoothScrollbar` if you want smooth wheel scrolling in the box too. Tell Lenis which elements to use with `config`, and turn `updateGlobalState` off. Lenis needs the elements when it starts, so keep them in state:

```jsx
function Chat({ children }) {
  const [wrapper, setWrapper] = useState(null)
  const [content, setContent] = useState(null)
  const scrollbar = useRef(null)
  return (
    <>
      <button onClick={() => scrollbar.current.scrollTo('bottom')}>Latest message</button>
      <div ref={setWrapper} style={{ height: 400, overflow: 'auto' }}>
        <div ref={setContent}>{children}</div>
      </div>
      {wrapper && content && (
        <SmoothScrollbar ref={scrollbar} updateGlobalState={false} config={{ wrapper, content }} />
      )}
    </>
  )
}
```

Trackers and `useScrollbar()` then stay with the page. The box scrolls through its own ref.

Without that prop, `useScrollbar()` and the classes on `<html>` belong to the scrollbar that mounted last. When it unmounts, the one before it gets them back. Every scrollbar writes its position to `scroll` when it moves, and meshes follow that position, so a page with tracked meshes needs `updateGlobalState={false}` on the box.

#### Use without GlobalCanvas

💡**Note:** _You can use `SmoothScrollbar` independently based on the project needs. If the project doesn't need WebGL, you can still use the scrollbar to implement smooth scrolling, and stay flexible to add Canvas later in the project if needed._

```jsx
import { SmoothScrollbar } from '@14islands/r3f-scroll-rig/scrollbar'
```

💡 _A The `scrollbar` import target excludes all `@react-three/fiber`, `three` related imports and allows you to slim down the bundle size._

### `<UseCanvas>`

This component tunnels the children to the GlobalCanvas using the `useCanvas` hook. It's basically just the same, but a bit more user friendly

The children will stay mounted on the canvas until this component unmounts.

#### Render Props

```tsx
<UseCanvas
  children: JSX.Element | (props) => JSX.Element
  id?: string  // persistent layout ID (optional: see below)
  dispose?: boolean // dispose on unmount (optional: true by default)
  [key: string]: any // props to reactively tunnel to the child
>
  <MyMeshComponent />
</UseCanvas>
```

`id` can be used to indicate that the same canvas componets is to be shared between DOM components. For instance it can prevent a mesh from unmounting when navigating to a new page, if that same mesh with the same ID is also present on the new page. This is similar to how Framer Motions layoutId works, but without the automatic layout animation.

When several `UseCanvas` share an `id`, the child gets all their props merged:

- A `UseCanvas` rendered inside the `GlobalCanvas` (for instance pre-rendered in its children to load a mesh before any page uses it) is a default. Any `UseCanvas` with the same `id` on the page overrides the props it passes.
- Among the rest, the most recently mounted one wins. During a page transition that is the new page.
- Props passed only by a `UseCanvas` that has unmounted keep their last value.

Which one re-rendered last doesn't matter. A pre-rendered `<UseCanvas id="hero" track={{}}>` that re-renders while a page is using `id="hero"` won't take the mesh away from that page.

The props added to `UseCanvas` will be tunneled and applied to the child component running inside the GlobalCanvas. It automatically updates the canvas component's props when any of the them change.

```jsx
const [isOpen, setIsOpen] = useState(false)

return (
  <div onClick={() => setIsOpen(true)}>
    <UseCanvas isOpen={isOpen}>
      <MyMesh /* I will receieve all props from UseCanvas when they update */ />
    </UseCanvas>
  </div>
)
```

### `<ScrollScene>`

Tracks a DOM element and renders a Threejs Scene that matches the position in the viewport during scroll.

The child component is passed `scale` which can be used to match the DOM element's size. It's also passed `scrollState` which contains information regarding it's position in the viewport, this is useful for things like parallax or animations. By default it will also hide the children when leaving the viewport.

```tsx
<ScrollScene
  track: RefObject            // DOM element to track (ref)
  tracker?: Tracker           // follow this instead of `track`, for instance the result of useStickyScene()
  children: (props) => JSX.Element  // render function
  as?: string = "scene"       // renders as a Scene by default
  inViewportMargin?: string   // IntersectionObserver rootMargin. Default: the overscan of the canvas, "0%" without
  inViewportThreshold?: number = 0  // IntersectionObserver threshold
  hideOffscreen?: boolean = true // Hide scene when outside viewport
  visible?: boolean = true    // Scene visibility
  debug?: boolean = false     // Render a debug plane and show 50% opacity of DOM element
  scissor?: boolean = false   // Render as separate pass in a scissor
  margin?: number             // margin added outside scissor
  priority?: number = 1       // useFrame priority for scissor render
  >
  { ({ scale, ...props }) => (
    <mesh scale={scale}>
      <planeGeometry />
      <meshBasicMaterial color="turquoise" />
    </mesh>
  )}
</ScrollScene>
```

The child node will be passed the following `props`:

```ts
track: RefObject // HTML element being tracked
scale: number[]  // HTML element dimensions converted to world scale
scrollState: {
  // transient state - not reactive
  inViewport: boolean // boolean - true if currently in viewport
  progress: number // number - 0 when below viewport. 1 when above viewport
  visibility: number // number - percent of item height in view
  viewport: number // number - percent of window height scrolled since visible
  pinned?: number // number - with useStickyScene() and StickyScrollScene: 0 when the element sticks, 1 when it lets go
}
inViewport: boolean // boolean set to true while in viewport (+/- inViewportMargin)
priority: number // the parent useFrame priority (0 when GlobalCanvas has globalRender={false})
props: any[] // tunneled from the parent
```

_Note: this is an abstraction on top of the <a href="#usetracker">useTracker</a> hook._

### `<ViewportScrollScene>`

Tracks a DOM element similar to ScrollScene, but renders a virtual scene in a separate pass.

This makes it possible to use different lights and camera settings compared to the global scene, at the cost of one extra render per instance.

The child receives the same props as the ScrollScene provides.

```tsx
<ViewportScrollScene
  track: RefObject            // DOM element to track (ref)
  tracker?: Tracker           // follow this instead of `track`, for instance the result of useStickyScene()
  children: (props) => JSX.Element  // render function
  orthographic?: boolean = false // uses a perspective camera by default
  inViewportMargin?: string   // IntersectionObserver rootMargin. Default: the overscan of the canvas, "0%" without
  inViewportThreshold?: number = 0  // IntersectionObserver threshold
  hideOffscreen?: boolean = true // Hide scene when outside viewport
  margin?: number             // margin added outside scissor
  visible?: boolean = true    // Scene visibility
  debug?: boolean = false     // Render a debug plane and show 50% opacity of DOM element
  priority?: number = 1       // useFrame priority
  hud?: boolean               // clear depth
  camera?: any                // camera overrides
  >
  { ({ scale, ...props }) => (
    <mesh scale={scale}>
      <planeGeometry />
      <meshBasicMaterial color="turquoise" />
    </mesh>
  )}
</ViewportScrollScene>
```

The child node will be passed the following `props`:

```ts
track: RefObject // HTML element being tracked
scale: number[]  // HTML element dimensions converted to world scale
scrollState: {
  // transient state - not reactive
  inViewport: boolean // boolean - true if currently in viewport
  progress: number // number - 0 when below viewport. 1 when above viewport
  visibility: number // number - percent of item height in view
  viewport: number // number - percent of window height scrolled since visible
  pinned?: number // number - with useStickyScene() and StickyScrollScene: 0 when the element sticks, 1 when it lets go
}
inViewport: boolean // boolean set to true while in viewport (+/- inViewportMargin)
priority: number // the parent useFrame priority
props: any[] // tunneled from the parent
```

_Note: this is an abstraction on top of the <a href="#usetracker">useTracker</a> hook._

### `<PreloadAssets>`

_Experimental._ Loads a manifest of assets inside the `GlobalCanvas` and gives an explicit ready signal. Use it instead of drei's `useProgress`, which follows three's `DefaultLoadingManager`: that manager goes idle between waves of requests, counts files instead of bytes, and only knows about requests that have already started.

```tsx
import { KTX2Loader, GLTFLoader } from 'three-stdlib'

;<GlobalCanvas>
  {/* before the content that reads the assets, so its requests go out first */}
  <PreloadAssets
    assets={[
      '/textures/hero.ktx2', // critical by default, type from the extension
      { url: '/models/ring.glb', size: 2_400_000 }, // size in bytes: exact progress from the start
      { url: '/textures/footer.ktx2', group: 'deferred' }, // starts after the critical group
    ]}
    loaders={{ ktx2: KTX2Loader, gltf: GLTFLoader }} // the classes your hooks use
    transcoderPath="/basis/" // self-hosted basis transcoder, required for ktx2
    onReady={() => {}}
  />
</GlobalCanvas>
```

```ts
assets: (string | {
  url: string | string[]           // an array is one entry, for hooks that take an array (see below)
  type?: 'texture' | 'ktx2' | 'gltf' | 'file' // default: from the extension (.ktx2, .glb/.gltf, images, anything else)
  group?: 'critical' | 'deferred' = 'critical'
  size?: number                    // bytes
  loader?: LoaderClass             // per-asset loader class
  extensions?: (loader) => void    // like useLoader's third argument
  configure?: (asset, gl) => void  // runs before the GPU upload, e.g. colorSpace, flipY or anisotropy
})[]
loaders?: { texture?, ktx2?, gltf?, file? } // defaults: TextureLoader, FileLoader. ktx2 and gltf have none
extensions?: { texture?, ktx2?, gltf?, file? } // loader extensions per type
transcoderPath?: string
warmup?: boolean = true
deferred?: 'auto' | 'manual' = 'auto' // 'manual': the deferred group waits for loadDeferred()
onReady?: () => void
```

How it behaves:

- **Groups.** Every critical asset starts at once. Deferred assets start when every critical asset has loaded or failed. A `<PreloadAssets>` mounted before `ready` adds its critical assets to the wait. One mounted after `ready` loads everything right away.
- **Same cache as R3F.** Assets are loaded through R3F's `useLoader` cache, keyed `[LoaderClass, url]`. `useLoader(TextureLoader, url)`, drei's `useTexture(url)`, `useKTX2(url)` and `useGLTF(url)` return the preloaded object: no second request, decode or GPU upload. Two things break the match:
  - a different loader class. drei uses `KTX2Loader` and `GLTFLoader` from `three-stdlib`, which are not the classes in `three/examples/jsm`. Pass the ones your hooks use in `loaders`.
  - the array form. `useTexture([a, b])` is cached under `[TextureLoader, a, b]`, one entry for both URLs, so it doesn't find the preloaded `a` and `b`. It loads them again and gets its own textures, which are decoded and uploaded to the GPU a second time. With cacheable responses the browser usually serves the files from its cache, so the cost is the duplicate textures and uploads more than the network.
- **You don't need the array form with the preloader.** Outside a preloader, `useTexture([a, b])` is the way to load in parallel: separate `useTexture(a)` and `useTexture(b)` calls in one component load one after the other, because the first call suspends before the second runs. `<PreloadAssets>` already requests every critical asset at once before the scenes render, so single-URL calls find their asset in the cache, don't suspend and don't form a waterfall. Use `useTexture(url)` per texture, or `useAsset(url)`, which never suspends.
- **Array entries, if you keep array hooks.** An entry with an array of URLs is preloaded under the same key: `{ url: [a, b] }` is what `useTexture([a, b])` reads. The URLs and their order must match the hook's exactly, so build both from one list. Read it with `useAsset([a, b])`, which returns the array. `useAsset(a)` doesn't see URLs inside an array entry. Loaders give no per-file progress for an array, so it counts as `size`, or as that many average-sized files, and moves when the whole entry has arrived.
- **KTX2.** The loader gets `detectSupport(gl)` and your `transcoderPath`, and the transcoder is fetched together with the first textures instead of after them. There is no CDN default. Copy `node_modules/three/examples/jsm/libs/basis/` (`examples/js/libs/basis/` before three r148) to your public folder. If a component calls `useKTX2` for a URL that is not preloaded, pass it the same path: `useKTX2(url, '/basis/')`.
- **GPU warm-up.** Each texture is uploaded with `gl.initTexture` when it arrives, so the first frame that shows it does not stall on the upload. glTF scenes are also compiled with `gl.compileAsync` where three has it (r158+, non-blocking with `KHR_parallel_shader_compile`). Older three skips that step. `preloadScene` from `useScrollRig` is the blunt alternative: one blocking render of the whole scene with culling off.
- **Uploads after `ready`.** Once something is on screen, textures are uploaded one per animation frame, so a batch of deferred assets doesn't drop frames. Before `ready` they go up as fast as possible.
- **Settings that need a re-upload.** Changing filters, anisotropy, `flipY` or the color space after the upload (and setting `needsUpdate`) uploads the whole texture again. Set them in `configure`, which runs before the upload and gets the renderer: `configure: (t, gl) => (t.anisotropy = gl.capabilities.getMaxAnisotropy())`.
- **Failures.** A failed asset is reported in `errors` and counts as settled. It never holds up `ready`.
- **`frameloop="demand"`.** A frame is requested when an asset arrives.

#### From prototype to preloaded

Build scenes with the usual hooks (`useTexture`, `useKTX2`, `useGLTF`, `useLoader`). When the asset list settles, add `<PreloadAssets>` with the same URLs. The hooks don't change: they find the preloaded assets in R3F's cache. Check four things, or the hook loads its own copy:

1. **The same URL string.** `/a.ktx2` and `/a.ktx2?v=2`, or a relative and an absolute URL, are different cache keys.
2. **The same loader class.** For drei hooks, the three-stdlib classes in `loaders`.
3. **Array hooks.** `useTexture([a, b])` needs an array entry `{ url: [a, b] }` in the same order, or switch to one `useTexture(url)` per texture.
4. **KTX2 transcoder.** The same path in `transcoderPath` and in `useKTX2(url, path)`.

An asset missing from the manifest still loads when its scene renders. It just doesn't count toward `ready` or `progress`, and it starts late.

#### What happens when

1. `<PreloadAssets>` renders: every critical request goes out at once, before the scenes below it render.
2. Right after that render, the assets are added to the store: `total` counts them and `progress` starts moving.
3. Each asset arrives. Hooks suspended on it resume as soon as R3F's cache has it (drei's hooks upload their textures themselves). The preloader runs `configure`, uploads the textures (and compiles glTF shaders on three r158+), then marks the asset `loaded`. `useAsset` returns it from that moment, already uploaded, and a frame is requested.
4. The last critical asset settles (loaded or failed): `ready` turns true, `progress` is 1, `onReady` and `assetsReady()` fire, and the deferred group starts.

#### Structuring scenes

Put `<PreloadAssets>` first in the `GlobalCanvas` children, outside any `<Suspense>` you add. Then pick, per scene, how it waits for its assets.

**Suspense per scene: keep the hooks.** Give every scene that calls a suspending hook its own boundary. Each scene appears when its own assets arrive, and the others keep rendering.

```tsx
<GlobalCanvas>
  <PreloadAssets assets={manifest} loaders={{ ktx2: KTX2Loader }} transcoderPath="/basis/" />
  {headerTextures.map((url) => (
    <Suspense key={url} fallback={null}>
      <HeaderScene url={url} /> {/* useKTX2(url, '/basis/') inside */}
    </Suspense>
  ))}
</GlobalCanvas>
```

**No Suspense: `useAsset`.** The scene renders nothing until its asset is there, and never suspends. This is the simplest choice for persistent scenes, and it can't blank anything else. The asset must be in the manifest: `useAsset` doesn't start loads.

```tsx
function HeaderScene({ url, scale }) {
  const texture = useAsset<Texture>(url)
  if (!texture) return null
  return (
    <mesh scale={scale}>
      <planeGeometry />
      <meshBasicMaterial map={texture} />
    </mesh>
  )
}
```

**Gate on `ready`: everything at once.** For an intro where all pieces must show on the same frame, mount the scenes when `ready` turns true. The hooks then find every asset in the cache and never suspend, so no boundary is needed.

```tsx
function Intro() {
  const ready = usePreloader((s) => s.ready)
  return ready ? <IntroScenes /> : null // useTexture / useKTX2 inside, all cache hits
}
```

**Other suspending components hold a scene too.** drei's `<Text>` suspends until its font is loaded and processed, so a label inside an image scene makes the image wait for the font. Give such parts their own boundary:

```tsx
<mesh>...</mesh>
<Suspense fallback={null}>
  <Text font="/fonts/label.woff">{label}</Text>
</Suspense>
```

**Avoid one `<Suspense>` around every scene,** and suspending hooks with no boundary of their own. R3F's `<Canvas>` wraps its children in a Suspense boundary, so a hook with no boundary of its own suspends the whole canvas. While any scene under a shared boundary waits, everything under it disappears, including content that was already showing. That boundary also catches a scene whose asset is missing from the manifest, or one that loads late. `ready` and `progress` keep working either way. Only the scenes are held back.

#### Holding the page until `ready`

To keep the page behind a loading screen until the critical assets are in, suspend on `assetsReady()`. With server rendering, return early on the server so the static HTML still contains the page:

```tsx
import { suspend } from 'suspend-react'

function WaitForAssets() {
  if (typeof window === 'undefined') return null
  suspend(assetsReady, ['assets-ready'])
  return null
}
```

With `@14islands/react-page-transitions`, render it inside the page (a layout component every page uses), not around `<PageTransitions>`. The page then suspends under the library's own boundary, and the appear transition plays when it resumes.

#### No jank when the page appears

Three kinds of GPU work land in the first frames of an intro animation unless they happen earlier:

- **Deferred assets.** With `deferred="manual"`, the deferred group waits for `loadDeferred()`. Call it when the intro has finished. It only holds back assets that nothing else loads: a scene that calls `useKTX2(url)` for a deferred asset downloads and uploads it itself as soon as it mounts. Mount such scenes with `useAsset` (render nothing until the asset is there), so the hooks inside only read the cache.
- **Re-uploads.** See `configure` above.
- **Shader compiles.** A material compiles in the first frame that draws it, and meshes waiting for an intro are usually hidden, which three's `compile()` skips. `compileScene()` compiles everything in the global scene, hidden objects included, with `compileAsync` where three has it. Call it while the loading screen covers the canvas, once the critical scenes have mounted. Meshes that mount with the page, after the loading screen, aren't in the scene yet: pre-render an invisible mesh with the same material in the `GlobalCanvas` so its program is compiled and cached.

```tsx
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve))
// in the loading screen's gate: assets on the GPU, scenes mounted, shaders compiled
await assetsReady().then(nextFrame).then(nextFrame).then(compileScene)
// when the intro is done
loadDeferred()
```

#### Keeping the manifest complete

Derive the manifest from the same data that renders the scenes, so the two can't drift apart. For instance, each scene module exports a function that lists its URLs from its props, and the page builds the manifest from the page data it already has:

```tsx
// HeaderScene.tsx
export const headerAssets = (slides: Slide[]) => slides.map((s) => s.textureUrl)

// page
<PreloadAssets assets={[...introAssets(page.intro), ...headerAssets(page.slides)]} />
```

Add `size` from the build or the CMS (a file `stat`, or the image metadata) for exact byte progress.

#### Finding the URLs: `recordAssets`

_Development only._ Records every URL a three.js loader starts and compares it with the manifest. Call it before the app renders, at the top of the entry file:

```ts
import { recordAssets } from '@14islands/r3f-scroll-rig'

if (process.env.NODE_ENV === 'development') recordAssets()
```

Browse the pages. About a second after an asset loads that isn't in any `<PreloadAssets>`, a `console.warn` lists it. `assetReport()`, or `window.__scrollRigAssets()` in the console, returns:

```ts
loads: { url, type, startedAt, afterReady, listed, size }[] // everything three.js loaders started, in order
unlisted: RecordedLoad[] // loaded, but in no manifest
unused: string[]         // in a manifest and loaded, but no rendered scene references it now (textures, ktx2, glTF)
manifest: { url, group, size }[] // a manifest to paste: every load, in order
```

In the suggested `manifest`:

- **`group`:** listed assets keep theirs. Unlisted assets that started before `ready` are `critical`, and the ones after it are `deferred`. Without a `<PreloadAssets>`, `ready` never comes, so everything is `critical`: move what isn't needed for the first screen to `deferred`.
- **`size`:** the encoded body size from the Resource Timing API. Assets from another origin need a `Timing-Allow-Origin` header, or `size` is left out.

The workflow: prototype with hooks, browse every page with `recordAssets()` on, and paste `assetReport().manifest`. Then build the manifest from page data as above, and keep the recorder on in development to catch what goes missing later.

Limits:

- It sees loaders that use three's `DefaultLoadingManager`. That's every loader `useLoader` and drei create, but not a loader built with its own `LoadingManager`.
- Files a glTF loads itself (images, buffers) are left out, and so are decoder files (basis transcoder, Draco). The glTF is listed, and that's the entry the manifest needs.
- URLs are compared as written. `a.png` and `/a.png` are different cache keys, so a warning about an asset you did list usually means the strings differ.
- An array entry is reported per URL. Put the array back together if a hook reads it as an array.
- `unused` checks the scenes rendered since the recording started, including `ViewportScrollScene` scenes, as they are when you call `assetReport()`. An asset whose mesh is gone by then (an intro that has finished, a page you left) is reported too. Textures count in material properties and uniforms, arrays included. Plain files are never reported as unused, because there's no way to tell.

## Hooks

### `useScrollbar`

Use this to access the scrollbar and current scroll information.

```tsx
import { useScrollbar } from '@14islands/r3f-scroll-rig'

const {
  enabled: boolean, // True if SmoothScrollbar is enabled
  scroll: {
    // transient scroll information
    y: number
    x: number
    limit: number
    velocity: number
    progress: number
    direction: number // 1 forward, -1 back, 0 at rest
  },
  scrollTo: (target: number | string | element, options?) => void, // scroll to a position, selector or element. Options go to Lenis scrollTo (offset, immediate, duration, easing, lock, onComplete...)
  onScroll: (cb) => unbindFunc // subscribe to scroll events
} = useScrollbar()
```

#### Use without GlobalCanvas

💡 You can import and use `useScrollbar` in isolation from a separate `scrollbar` target. This excludes all `@react-three/fiber`, `three` related imports and allows you to slim down the bundle size.

```jsx
import { useScrollbar } from '@14islands/r3f-scroll-rig/scrollbar'
```

### `useScrollRig`

Hook to access current scroll rig state and functions related to rendering.

```tsx
import { useScrollRig } from '@14islands/r3f-scroll-rig'

const {
  isCanvasAvailable: boolean, // True if webgl is enabled and GlobalCanvas has been added to the page. False while the browser has taken WebGL away
  hasSmoothScrollbar: boolean, // True if a smooth scrollbar is currently enabled onm the DOM content
  scaleMultiplier: number, // current viewport unit scaling = 1 by default
  reflow: () => void, // tigger re-calculation of elements position (called automatically on resize), () => void
  debug: boolean, // whether the GloblCanvas is in debug mode or not
  // Advanced render API
  preloadScene: ({ scene?: Scene; camera?: Camera; layer?: number }, callback) => void, // request scene to do a preload render before next frame
  requestRender: (layers?: number[]) => void, // request the global render loop to render next frame
  renderScissor: ({ gl, scene, camera, top, left, width, height, layer, autoClear, clearDepth}) => void, // renders scene with a scissor to the canvas
  renderViewport:  ({ gl, scene, camera, top, left, width, height, layer, autoClear, clearDepth}) => void, // renders a scene inside a viewport to the canvas,
} = useScrollRig()
```

### `useTracker`

Used internally by `ScrollScene` and `ViewportScrollScene` to track DOM elements as the user scrolls.

This hook makes a single call to `getBoundingClientRect` when it mounts and then uses scroll offsets to calculate the element's position during scroll.

It measures again when the window or the height of `document.body` changes, not when only the element itself does. Call `reflow()` from [useScrollRig](#usescrollrig) in that case.

It returns `scale` and `position` in Three.js units. `position` is not reactive to avoid expensive re-renders, so you need to read its properties in a rAF or on scroll.

```ts

interface TrackerOptions {
  rootMargin?: string = "0%" // IntersectionObserver
  threshold?: number = 0 // IntersectionObserver
  autoUpdate?: boolean = true // auto updates position/bounds/scrollState on scroll
}

const tracker: Tracker = useTracker(track: MutableRefObject<HTMLElement>, options?: TrackerOptions)

interface Tracker {
  rect: DOMRect // reactive pixel size
  scale: vec3 // reactive viewport unit scale
  inViewport: Boolean // reactive
  bounds: Bounds // non-reactive pixel bounds - updates on scroll
  position: vec3 // non-reactive viewport unit position, updates on scroll
  scrollState: ScrollState // non-reactive scroll stats, updates on scroll
  update: () => void // use to manually update position/bounds/scrollState
}
```

`vec3` is 3-dimensional vector type from [vecn](https://www.npmjs.com/package/vecn) that support swizzling and object notation. You can do things like:

```js
position.x === position[0]
position.xy // [x, y]
scale.xy.min() // Math.min(scale.x, scale.y)
```

The `scrollState` is also passed down to the children of `ScrollScene` and `ViewportScrollScene`:

```ts
export interface ScrollState {
  inViewport: boolean
  progress: number
  visibility: number
  viewport: number
  pinned?: number // only from useStickyScene and StickyScrollScene
}
```

### `useStickyScene`

[useTracker](#usetracker) for an element that is `position: sticky`, or inside of one. `StickyScrollScene` is built on it. Three uses:

```jsx
import { ScrollScene, ViewportScrollScene, useScrollRig, useStickyScene } from '@14islands/r3f-scroll-rig'

// 1. A pinned scene with a camera and lights of its own
function PinnedModel({ track }) {
  const sticky = useStickyScene(track)
  return (
    <ViewportScrollScene track={track} tracker={sticky} hud camera={{ fov: 20 }}>
      {({ scale, scrollState }) => <Model scale={scale} scrollState={scrollState} />}
    </ViewportScrollScene>
  )
}

// 2. Several meshes in one pinned section: render one of these for each element
function PinnedImage({ track }) {
  const sticky = useStickyScene(track)
  return (
    <ScrollScene track={track} tracker={sticky}>
      {({ scale }) => <Image scale={scale} />}
    </ScrollScene>
  )
}

// 3. Your own scene. Leave out the frame callback if you only want to hold the canvas
function PinnedGroup({ track, children }) {
  const group = useRef()
  const { position, scrollState } = useStickyScene(track)
  const { requestRender } = useScrollRig()
  useFrame(() => {
    if (!scrollState.inViewport) return
    group.current.position.set(position.x, position.y, 0)
    group.current.rotation.y = scrollState.pinned * Math.PI
    requestRender() // ScrollScene does this for its children
  })
  return <group ref={group}>{children}</group>
}
```

```ts
const sticky: StickyTracker = useStickyScene(track: MutableRefObject<HTMLElement>, options?: StickySceneOptions)

interface StickySceneOptions {
  hold?: boolean = true // hold a `scrollWithPage` canvas still while the element sticks
  fillViewport?: boolean = false // track the whole viewport instead of the element
  rootMargin?: string // IntersectionObserver. Default: the overscan of the canvas
  threshold?: number = 0 // IntersectionObserver
}

interface StickyTracker extends Tracker {
  // rect: where the element is on the page while nothing sticks
  // bounds, position: where it is on screen, updated on scroll
  scrollState: ScrollState & { pinned: number } // 0 when it sticks, 1 when it lets go. The rest is about the parent
  area: Tracker & { track: RefObject<HTMLElement> } // the parent of the sticky element
}
```

- The element has to stick to the top: `position: sticky` with a `top`. One that never sticks, for instance because a media query turns it off, is followed like any other.
- It measures when it mounts, and again when the window or the height of the page changes. Call `reflow()` from [useScrollRig](#usescrollrig) after other changes.
- The hold is set at that moment and released on unmount. Only one range is held at a time, so elements that stick next to each other should do it between the same scroll positions.
- While the canvas is held, meshes on elements that scroll trail behind again. Don't show both at once for long.

### `useCanvas`

Hook used in regular DOM components to render something onto the `GlobalCanvas`.

```ts
const update = useCanvas(
  object: Object3D | (props) => Object3D,
  props = {},
  { key, dispose = true} = {}
): (props: any) => void
```

`object` will be added to the global canvas when this component is mounted and removed from the canvas when it unmounts.

`props` is an optional object can be used to automatically update those properties on the canvas object when they change due to a re-render of the parent component.

If `key` is specified, the mesh will not unmount as long as there are other hooks using this key. This can be used to make page transitions where an object moves seamlessly from one page to another.

if `dispose` is set to `false` - objects will never unmount from the canvas.

Returns a function that can be used to update the props of the `object` at any time.

```jsx
import { useCanvas } from '@14islands/r3f-scroll-rig'

function MyMesh() {
  return (
    <mesh>
      <boxGeometry args={[1,1,1]}/>
    </mesh>
  )
}

function MyComponent() {
  useCanvas(<MyMesh />)
  return null
}
```

### `useWindowSize`

The size of the viewport in pixels: `{ width, height }`. It re-renders when that changes.

It measures the canvas rather than `window.innerHeight`, so it doesn't change when the address bar of a phone hides. The `overscan` of a `scrollWithPage` canvas isn't counted, which `useThree().size` does.

```jsx
import { useWindowSize, useScrollRig } from '@14islands/r3f-scroll-rig'

function FullScreenPlane() {
  const { width, height } = useWindowSize()
  const { scaleMultiplier } = useScrollRig()
  return (
    <mesh scale={[width * scaleMultiplier, height * scaleMultiplier, 1]}>
      <planeGeometry />
    </mesh>
  )
}
```

### `useImageAsTexture`

Loads a `THREE.Texture` from a DOM image source.

Supports <picture> tags with multiple sources or responsive `srcset`.

It will wait for the DOM image to be loaded and then use the `currentSrc` to get a cache hit and upload the texture to the GPU.

It suspends until the texture is fully loaded and also notifies the Three.js `DefaultLoadingManager` that something is loading.

```jsx
function MyMesh({ imgTagRef, scale }) {
  const texture = useImageAsTexture(imgTagRef)
  return (
    <mesh scale={scale}>
      <planeGeometry />
      <meshBasicMaterial map={texture} />
    </mesh>
  )
}
```

### `usePreloader`

_Experimental._ State of `<PreloadAssets>`, from anywhere in the app (DOM or canvas). A zustand store: pass a selector to re-render only on what you read.

```ts
const { ready, progress, loaded, total, errors } = usePreloader()
const isReady = usePreloader((s) => s.ready)

ready: boolean // every critical asset loaded or failed, and uploaded. Never goes back to false
progress: number // 0..1 over the critical group, weighted by bytes. Never decreases, 1 exactly when ready
loaded: number // settled critical assets
total: number // registered critical assets
errors: { url: string | string[]; message: string }[]
deferred: { loaded: number; total: number }
assets: Record<string, AssetState> // per entry: status, bytesLoaded, bytesTotal, data, error
```

`assetsReady()` returns a promise for the same moment, for code outside React (`suspend(assetsReady, [])` in a page transition, for instance).

Progress uses the declared `size`, or the `Content-Length` of the response once its first progress event arrives. Images (`TextureLoader`) send no progress events: without a `size` they count as an average-sized file. Declare sizes, generated at build time, for exact progress.

### `useAsset`

_Experimental._ The asset `<PreloadAssets>` loaded for a URL, or `undefined` while it loads or if it failed. It never suspends, so one slow asset doesn't blank everything under a shared `<Suspense>`. Render the mesh once the asset is there:

```tsx
function Hero({ scale }) {
  const texture = useAsset<Texture>('/textures/hero.ktx2')
  if (!texture) return null
  return (
    <mesh scale={scale}>
      <planeGeometry />
      <meshBasicMaterial map={texture} />
    </mesh>
  )
}
```

Mount the mesh when the texture exists rather than adding `map` to an existing material: three needs `material.needsUpdate` when a map is added later.

For an array entry, pass the same array: `useAsset<Texture[]>([a, b])`.

## Powerups

Ready-made scenes on top of the components above. They have an entry of their own, which needs `@react-three/drei`:

```jsx
import {
  StickyScrollScene,
  ParallaxScrollScene,
  WebGLImage,
  WebGLText,
} from '@14islands/r3f-scroll-rig/powerups'
```

### `<StickyScrollScene>`

A `ScrollScene` for an element that is `position: sticky`, or inside of one. The mesh stops where the browser stops the element.

```jsx
import { StickyScrollScene } from '@14islands/r3f-scroll-rig/powerups' // needs @react-three/drei

const section = (
  <section style={{ height: '300vh' }}>
    <div ref={el} style={{ position: 'sticky', top: 0, height: '100vh' }} />
    <UseCanvas>
      <StickyScrollScene track={el}>
        {({ scale, scrollState }) => <Model scale={scale} scrollState={scrollState} />}
      </StickyScrollScene>
    </UseCanvas>
  </section>
)
```

Takes the props of `ScrollScene`, and:

```tsx
<StickyScrollScene
  hold?: boolean = true          // hold a `scrollWithPage` canvas still while the element sticks
  fillViewport?: boolean = false // size and position of the whole viewport instead of the element
  stickyLerp?: number = 1        // below 1 the mesh eases to its place
/>
```

The children get the props of a `ScrollScene`, and `parentScale`, the size of the parent of the sticky element. `scrollState` has two kinds of progress:

- `progress` belongs to the parent: 0 when it enters the viewport at the bottom, 1 when it has left at the top.
- `pinned` is 0 until the element sticks, and 1 from the moment it lets go.

For a camera of its own, several meshes in one section, or a scene that places itself, use [useStickyScene](#usestickyscene).

### `<ParallaxScrollScene>`

A `ScrollScene` that moves faster or slower than the page.

```jsx
<ParallaxScrollScene track={el} speed={1.5}>
  {({ scale }) => (
    <mesh scale={scale}>
      <planeGeometry />
    </mesh>
  )}
</ParallaxScrollScene>
```

`speed` is `1` by default, which moves with the page. Above 1 is faster, below 1 slower. The mesh is on its element when that's in the middle of the screen, and away from it everywhere else. It takes the props of `ScrollScene`.

### `<WebGLImage>`

Draws an `<img>` with your own shaders. It loads the texture with [useImageAsTexture](#useimageastexture), so it needs a `<Suspense>` around it.

```jsx
import { Suspense, useRef } from 'react'
import { ScrollScene, UseCanvas, styles } from '@14islands/r3f-scroll-rig'
import { WebGLImage } from '@14islands/r3f-scroll-rig/powerups'

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`

const fragmentShader = `
  uniform sampler2D u_texture;
  uniform bool u_loaded;
  uniform float u_progress;
  varying vec2 vUv;
  void main() {
    vec4 color = u_loaded ? texture2D(u_texture, vUv) : vec4(0.0);
    gl_FragColor = vec4(color.rgb * u_progress, color.a);
  }`

function Image({ src, alt }) {
  const img = useRef(null)
  return (
    <>
      <img ref={img} src={src} alt={alt} crossOrigin="anonymous" className={styles.hidden} />
      <UseCanvas>
        <ScrollScene track={img}>
          {({ scale, scrollState }) => (
            <Suspense fallback={null}>
              <WebGLImage
                el={img}
                scale={scale}
                scrollState={scrollState}
                vertexShader={vertexShader}
                fragmentShader={fragmentShader}
              />
            </Suspense>
          )}
        </ScrollScene>
      </UseCanvas>
    </>
  )
}
```

```tsx
<WebGLImage
  el: RefObject               // the <img>
  scale: vec3                 // from ScrollScene
  scrollState: ScrollState    // from ScrollScene
  vertexShader: string
  fragmentShader: string
  widthSegments?: number = 128  // of the plane. 1 is enough if the vertex shader doesn't bend it
  heightSegments?: number = 128
  invalidateFrameLoop?: boolean = false // draw every frame while it's on screen, for shaders that use u_time
/>
```

The shaders get these uniforms:

| Uniform | Type | Value |
| --- | --- | --- |
| `u_texture` | `sampler2D` | the image |
| `u_loaded` | `bool` | `true` once `u_texture` is set |
| `u_size` | `vec2` | size of the texture in pixels |
| `u_rect` | `vec2` | size of the mesh in world units |
| `u_res` | `vec2` | size of the canvas in pixels |
| `u_pixelRatio` | `float` | device pixel ratio of the canvas |
| `u_scaleMultiplier` | `float` | `scaleMultiplier` of the canvas |
| `u_time` | `float` | seconds it was drawn on screen |
| `u_velocity` | `float` | scroll speed |
| `u_progress`, `u_visibility`, `u_viewport` | `float` | the same as in `scrollState` |
| `u_color` | `vec3` | black, free for your own use |

### `<WebGLText>`

Draws text with the size, color, alignment, line height and letter spacing of an HTML element. It uses drei's `<Text>`, passes other props on to it, and needs a `<Suspense>` around it while the font loads.

```jsx
import { Suspense, useRef } from 'react'
import { ScrollScene, UseCanvas, styles } from '@14islands/r3f-scroll-rig'
import { WebGLText } from '@14islands/r3f-scroll-rig/powerups'

function Headline({ children }) {
  const el = useRef(null)
  return (
    <>
      <h1 ref={el} className={styles.transparentColor}>
        {children}
      </h1>
      <UseCanvas>
        <ScrollScene track={el}>
          {({ scale }) => (
            <Suspense fallback={null}>
              <WebGLText el={el} scale={scale} font="/fonts/headline.woff">
                {children}
              </WebGLText>
            </Suspense>
          )}
        </ScrollScene>
      </UseCanvas>
    </>
  )
}
```

```tsx
<WebGLText
  el: RefObject               // the element to copy the style from
  scale: vec3                 // from ScrollScene
  children: ReactNode         // the text
  font?: string               // URL of the font file (woff, ttf or otf, not woff2). CSS fonts don't reach the canvas
  color?: string              // instead of the element's color
  fontOffsetX?: number = 0    // move the text, as a fraction of the font size, if the font sits differently in WebGL
  fontOffsetY?: number = 0
  material?: Material
  overrideEmissive?: boolean = false // also set the material's emissive to `color`
/>
```

If the element's text is transparent, as with `styles.transparentColor`, it takes the color of the parent.
