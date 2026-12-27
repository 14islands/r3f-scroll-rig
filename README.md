# @14islands/r3f-scroll-rig

![npm](https://img.shields.io/npm/v/@14islands/r3f-scroll-rig?color=magenta&style=flat-square)

Progressively enhance a React website with WebGL using `@react-three/fiber` and smooth scrolling.

<p align="center">
  <img width="49.5%" src="https://www.dropbox.com/s/kqaweg996jtb2ho/14islands600_10fps_2.gif?dl=0&raw=1" style="float:left" />
  <img width="49.5%" src="https://www.dropbox.com/s/vmpqf17oy0otkkl/pluto600_10fps.gif?dl=0&raw=1" style="float:right" />
</p>

[ <a href="#features-">Features</a> |
<a href="#introduction-">Introduction</a> |
<a href="#installing-">Installing</a> |
<a href="#getting-started-">Getting Started</a> |
<a href="#upgrading-from-8">Upgrading from 8</a> |
<a href="#examples--tutorials-">Examples</a> |
<a href="#api-%EF%B8%8F">API</a> |
<a href="#gotchas-">Gotchas</a> ]

# Features 🌈

- 🔍 Tracks DOM elements and draws Three.js objects in their place using correct scale and position.
- 🤷 Framework agnostic - works with Next.js, Vite, Gatsby etc.
- 📐 Can render objects in viewports. Makes it possible for each object to have a unique camera, lights, environment map, etc.
- 🌠 Helps load responsive images from the DOM. Supports `<picture>`, `srcset` and `loading="lazy"`
- 🚀 Optimized for performance. Calls `getBoundingClientRect()` once on mount, and uses IntersectionObserver/ResizeObserver to keep track of elements.
- 🧈 Uses [Lenis](https://github.com/darkroomengineering/lenis) for accessible smooth scrolling
- ♻️ Works with the @react-three ecosystem, like [Drei](https://github.com/pmndrs/drei) and [react-spring](https://www.react-spring.dev/) (which needs [an extra line](/docs/api.md#rendering-on-demand) when you render on demand)
- 🪂 The page stays complete without WebGL: elements a mesh replaces show again when the canvas fails

# Introduction 📚

Mixing WebGL with scrolling HTML is hard. One way is to have multiple canvases, but there is a browser-specific limit to how many WebGL contexts can be active at any one time, and resources can't be shared between contexts.

<img align="right" width="40%" src="https://user-images.githubusercontent.com/420472/191715313-cc813f47-4e4a-454f-a2f5-d8e2ec998c95.jpeg" />

The scroll-rig has only one shared `<GlobalCanvas/>` that stays in between page loads.

React DOM components can choose to draw things on this canvas while they are mounted using a custom hook called `useCanvas()` or the `<UseCanvas/>` tunnel component.

The library also provides means to sync WebGL objects with the DOM while scrolling. We use a technique that tracks “proxy” elements in the normal page flow and updates the WebGL scene positions to match them.

The `<ScrollScene/>`, `<ViewportScrollScene/>` or the underlying `useTracker()` hook will detect initial location and dimensions of the proxy elements, and update positions while scrolling.

With a mouse wheel, `SmoothScrollbar` scrolls the page from the main thread in the same frame that draws the meshes, so both move in lockstep. Phones scroll on a thread of their own. There the canvas has to travel with the page, which is what `scrollWithPage="touch"` does.

Further reading: [Progressive Enhancement with WebGL and React](https://medium.com/14islands/progressive-enhancement-with-webgl-and-react-71cd19e66d4)

# Installing 💾

```sh
yarn add @14islands/r3f-scroll-rig@next @react-three/fiber three
```

This README describes version 9, a prerelease that lives under the `next` tag. Without `@next` you get 8.x, which has [its own README](https://github.com/14islands/r3f-scroll-rig/tree/master).

Your app picks the versions of React, `@react-three/fiber`, `three` and `@react-three/drei`:

| | With React 19 | With React 18.2+ |
| --- | --- | --- |
| `@react-three/fiber` | 9.8+ | 8.18+ (`@react-three/fiber@8`) |
| `three` | 0.156+ | 0.144+ |
| `@react-three/drei`, only for the powerups | 10.7+, with three 0.159+ | 9.78+. From 9.95 it needs three 0.159+ |

Lenis is a regular dependency and comes along.

TypeScript needs `"moduleResolution": "bundler"`, which Vite and Next.js set for you. `node16` and `nodenext` don't find the types. With React 18, use `@types/react` 18.2.6 or newer.

## Working with a coding agent 🤖

The package ships its docs and an [agent skill](skills/r3f-scroll-rig/SKILL.md): setup, which component to use, tested examples to start from, what goes wrong and why, and a script that finds jank an agent can't see. Point your agent to it in `AGENTS.md` or `CLAUDE.md`:

```md
Before you work on WebGL or scrolling, read node_modules/@14islands/r3f-scroll-rig/skills/r3f-scroll-rig/SKILL.md
```

# Getting Started 🛫

1. Add `<GlobalCanvas>` to your layout. Keep it outside of your router to keep it from unmounting when navigating between pages. Pass it an element around the page as `eventSource`: R3F listens for the pointer there, so links and meshes both react, whether the canvas is in front of the page or behind it. See <a href="#gotchas-">how to catch events from both DOM and Canvas</a>.

2. Add `<SmoothScrollbar/>` to your layout. In order to perfectly match WebGL objects and DOM content, the browser scroll position needs to be animated on the main thread.

3. Phones scroll without waiting for the main thread. If meshes take the place of elements there, pass `scrollWithPage="touch"` to `GlobalCanvas`. For backgrounds and page transitions keep the fixed canvas, the default. See <a href="/docs/api.md#touch-and-other-native-scrolling">touch and other native scrolling</a>, or start from [SiteCanvas.tsx](skills/r3f-scroll-rig/examples/SiteCanvas.tsx), which has the settings for it.

<details open>
<summary>Vite</summary>

```jsx
// src/main.jsx
import { useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { GlobalCanvas, SmoothScrollbar } from '@14islands/r3f-scroll-rig'
import '@14islands/r3f-scroll-rig/css'
import App from './App'

function Root() {
  const page = useRef(null)
  return (
    <>
      <GlobalCanvas eventSource={page} eventPrefix="client" />
      <SmoothScrollbar />
      <div ref={page}>
        <App />
      </div>
    </>
  )
}

createRoot(document.getElementById('root')).render(<Root />)
```

</details>

<details>
<summary>Next.js, App Router</summary>

```jsx
// components/Shell.jsx
'use client'
import { useRef } from 'react'
import { GlobalCanvas, SmoothScrollbar } from '@14islands/r3f-scroll-rig'
import '@14islands/r3f-scroll-rig/css'

export function Shell({ children }) {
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

```jsx
// app/layout.jsx
import { Shell } from '../components/Shell'

export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  )
}
```

Every file that imports from the scroll-rig needs `'use client'`.

</details>

<details>
<summary>Next.js, Pages Router</summary>

```jsx
// pages/_app.jsx
import { useRef } from 'react'
import { GlobalCanvas, SmoothScrollbar } from '@14islands/r3f-scroll-rig'
import '@14islands/r3f-scroll-rig/css'

export default function App({ Component, pageProps }) {
  const page = useRef(null)
  return (
    <>
      <GlobalCanvas eventSource={page} eventPrefix="client" />
      <SmoothScrollbar />
      <div ref={page}>
        <Component {...pageProps} />
      </div>
    </>
  )
}
```

</details>

<details>
<summary>Gatsby.js</summary>

```jsx
// gatsby-browser.js, and the same in gatsby-ssr.js
import { useRef } from 'react'
import { GlobalCanvas, SmoothScrollbar } from '@14islands/r3f-scroll-rig'
import '@14islands/r3f-scroll-rig/css'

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

export const wrapRootElement = ({ element }) => <Root>{element}</Root>
```

</details>

4. Track a DOM element and render a Three.js object in its place

This is a basic example of a component that tracks the DOM and use the canvas to render a Mesh in its place:

```jsx
import { useRef } from 'react'
import { UseCanvas, ScrollScene, styles } from '@14islands/r3f-scroll-rig'

export function HtmlComponent() {
  const el = useRef(null)
  return (
    <>
      <div ref={el} className={styles.transparentColor}>
        Track me!
      </div>
      <UseCanvas>
        <ScrollScene track={el}>
          {({ scale }) => (
            <mesh scale={scale}>
              <planeGeometry />
              <meshBasicMaterial color="turquoise" />
            </mesh>
          )}
        </ScrollScene>
      </UseCanvas>
    </>
  )
}
```

## How it works:

- The page layout is styled using normal HTML & CSS
- The `UseCanvas` component is used to send its children to the `GlobalCanvas` while the component is mounted
- A `<ScrollScene>` is used to track the DOM element
- Inside the `<ScrollScene>` we place a mesh with the `scale` of the element
- `styles.transparentColor` hides the text behind the mesh. It shows again when WebGL isn't available

**⚠️ Note:** HMR might not work for the children of `<UseCanvas>` unless you defined them outside. Also, the props on the children are not reactive by default since the component is tunneled to the global canvas. <a href="/docs/api.md#usecanvas">Updated props need to be tunneled like this.</a>

Learn more about edge cases and solutions in the <a href="#gotchas-">gotchas section</a>.

## Without WebGL

Some visitors get no canvas: WebGL is turned off, the device is too slow, or a phone took the context away. Build the page so it's complete in HTML and CSS, and let the rig hide what a mesh replaces. That takes two things:

- Import `@14islands/r3f-scroll-rig/css` once, as above.
- Put `styles.hidden` on images and boxes, or `styles.transparentColor` on text, which stays selectable and readable for screen readers. Both show the element again when the canvas fails.

`isCanvasAvailable` tells your components whether there is a canvas:

```jsx
import { useRef } from 'react'
import { UseCanvas, ScrollScene, styles, useScrollRig } from '@14islands/r3f-scroll-rig'

export function Photo({ src, alt, children }) {
  const el = useRef(null)
  const { isCanvasAvailable } = useScrollRig()
  return (
    <>
      <img ref={el} src={src} alt={alt} className={styles.hidden} />
      {isCanvasAvailable && (
        <UseCanvas>
          <ScrollScene track={el}>{children}</ScrollScene>
        </UseCanvas>
      )}
    </>
  )
}
```

See <a href="/docs/api.md#without-webgl">without WebGL</a> for the other classes and for your own CSS.

# Upgrading from 8

- Check your versions against the <a href="#installing-">table above</a>. The peer ranges used to be open-ended.
- `useCanvasStore` is a zustand 5 hook now. A selector that returns a new object needs `useShallow`, and `subscribe()` takes a listener only.
- With `frameloop="demand"`, react-spring animations freeze partway until you <a href="/docs/api.md#rendering-on-demand">ask for the next frame</a>. That comes from R3F 8.17.
- With several scrollbars on a page, `useScrollbar()` controls the one that mounted last. Give a chat or a modal <a href="/docs/api.md#several-scrollbars">`updateGlobalState={false}`</a>.
- Phones still get the fixed canvas. `scrollWithPage="touch"` is new and stops meshes from trailing behind their elements.

The [changelog](changelog.md) has everything else.

# Examples & Tutorials 🎪

Tutorials:
- [Codrops Tutorial](https://tympanus.net/codrops/2023/10/10/progressively-enhanced-webgl-lens-refraction/)

Examples:
- [Specimen showcase](https://r3f-scroll-rig-showcase.vercel.app) ([source](showcase/)): a demo site of every feature in 9.0, with page transitions and post-processing. Doubles as a reference implementation.
- [ScrollScene basic example](https://codesandbox.io/s/hello-world-ibc8y7?file=/src/App.jsx)
- [ScrollScene with GLB model & events from both DOM & Canvas](https://codesandbox.io/s/scrollscene-with-glb-6l2fc3?file=/src/App.js)
- [ViewportScrollScene with custom camera and controls](https://codesandbox.io/s/hello-viewportscrollscene-fu0ky6?file=/src/App.jsx)
- [Loading textures from &lt;img&gt; tags](https://codesandbox.io/s/load-image-from-dom-n120ll?file=/src/App.jsx)
- [Load responsive texture from the DOM](https://codesandbox.io/s/load-responsive-picture-from-dom-rgcx4b?file=/src/App.jsx)
- [HTML parallax with useTracker() and Framer Motion](https://codesandbox.io/s/parallax-with-framer-motion-dx2v1p?file=/src/App.jsx)
- [A sticky ScrollScene from the powerups samples](https://codesandbox.io/s/r3f-scroll-rig-sticky-box-w5v4u7?file=/src/App.jsx)
- [A basic Post Processing example](https://codesandbox.io/p/sandbox/hello-scrollscene-forked-cp3n93?file=/src/App.jsx)

# API ⚙️

All components & hooks are described in the [API docs](/docs/api.md)

<table>
  <tr>
    <td valign="top">
      <h2><a href="/docs/api.md#components">Components</a></h2>
        <ul>
          <li><a href="/docs/api.md#globalcanvas">GlobalCanvas</a></li>
          <li><a href="/docs/api.md#smoothscrollbar">SmoothScrollbar</a></li>
          <li><a href="/docs/api.md#usecanvas">UseCanvas</a></li>
          <li><a href="/docs/api.md#scrollscene">ScrollScene</a></li>
          <li><a href="/docs/api.md#viewportscrollscene">ViewportScrollScene</a></li>
          <li><a href="/docs/api.md#preloadassets">PreloadAssets</a></li>
        </ul>
      <h2><a href="/docs/api.md#powerups">Powerups</a></h2>
        <ul>
          <li><a href="/docs/api.md#stickyscrollscene">StickyScrollScene</a></li>
          <li><a href="/docs/api.md#parallaxscrollscene">ParallaxScrollScene</a></li>
          <li><a href="/docs/api.md#webglimage">WebGLImage</a></li>
          <li><a href="/docs/api.md#webgltext">WebGLText</a></li>
        </ul>
       <td valign="top">
       <h2> <a href="/docs/api.md#hooks">Hooks</a></h2>
        <ul>
          <li><a href="/docs/api.md#usescrollrig">useScrollRig</a></li>
          <li><a href="/docs/api.md#usescrollbar">useScrollbar</a></li>
          <li><a href="/docs/api.md#usetracker">useTracker</a></li>
          <li><a href="/docs/api.md#usestickyscene">useStickyScene</a></li>
          <li><a href="/docs/api.md#usecanvas-1">useCanvas</a></li>
          <li><a href="/docs/api.md#usewindowsize">useWindowSize</a></li>
          <li><a href="/docs/api.md#useimageastexture">useImageAsTexture</a></li>
          <li><a href="/docs/api.md#usepreloader">usePreloader</a></li>
          <li><a href="/docs/api.md#useasset">useAsset</a></li>
        </ul>
      <h2>Functions</h2>
        <ul>
          <li><a href="/docs/api.md#with-scrollwithpage">holdCanvas</a></li>
        </ul>
    </td>

  </tr>
</table>

There are two more entries:

- `@14islands/r3f-scroll-rig/powerups` has ready-made scenes. It needs `@react-three/drei`.
- `@14islands/r3f-scroll-rig/scrollbar` has `SmoothScrollbar`, `useScrollbar` and `useTracker` without three.js, for <a href="/docs/api.md#use-without-globalcanvas">pages that only need smooth scrolling</a>.

# Gotchas 🧐

<details>
  <summary>The default camera</summary>

The default scroll-rig camera is locked to a 50 degree Field-of-View.

In order to perfectly match DOM dimensions, the camera distance will be calculated. This calculation is based on screen height since Threejs uses a vertical FoV. This means the camera position-z will change slightly based on your height.

You can override the default camera behaviour, and for instance set the distance and have a variable FoV instead:

```jsx
<GlobalCanvas camera={{ position: [0, 0, 10] }} />
```

Or change the FoV, which would move the camera further away in this case:

```jsx
<GlobalCanvas camera={{ fov: 20 }} />
```

If you need full control of the camera you can pass in a custom camera as a child instead.

</details>

<details>
  <summary>Use relative scaling</summary>
  Always base your sizes on the `scale` passed down from ScrollScene/ViewportScrollScene/useTracker in order to have consistent scaling for all screen sizes.

The `scale` is always matching the tracked DOM element and will update based on media queries etc.

```jsx
<ScrollScene track={el}>
  {({ scale }) => <mesh scale={scale} />}
</ScrollScene>
```

Scale is a 3-dimensional vector type from [vecn](https://www.npmjs.com/package/vecn) that support swizzling and object notation. You can do things like:

```js
position.x === position[0]
position.xy // [x, y]
scale.xy.min() // Math.min(scale.x, scale.y)
```

</details>

<details>
  <summary>Z-Fighting on 3D objects (scaleMultiplier)</summary>

By default the scroll-rig will calculate the camera FoV so that 1 pixel = 1 viewport unit.

In some cases, this can mess up the depth sorting, leading to visual glitches in a 3D model. A 1000 pixel wide screen would make the scene 1000 viewport units wide, and by default the camera will also be positioned ~1000 units away in Z-axis (depending on the FoV and screen height).

One way to fix this is to enable the [logarithmicDepthBuffer](https://threejs.org/docs/index.html?q=webglre#api/en/renderers/WebGLRenderer) but that can be bad for performance.

A better way to fix the issue is to change the GlobalCanvas `scaleMultiplier` to something like `0.01` which would make 1000px = 10 viewport units.

```jsx
<GlobalCanvas scaleMultiplier={0.01} />
```

The `scaleMultiplier` setting updates all internal camera and scaling logic. Hardcoded scales and positions would need to be updated if you change this setting.

</details>

<details>
  <summary>Matching exact hex colors</summary>

By default R3F uses ACES Filmic tone mapping which makes 3D scenes look great.

However, if you need to match hex colors or show editorial images, you can disable it per material like so:

```jsx
<meshBasicMaterial toneMapped={false} />
```

</details>

<details>
  <summary>Cumulative layout shift (CLS)</summary>

All items on the page should have a predictable height - always define an aspect ratio using CSS for images and other interactive elements that might impact the document height as they load.

The scroll-rig uses `ResizeObserver` to detect changes to the `document.body` height, for instance after webfonts loaded, and will automatically recalculate positions.

If this fails for some reason, you can trigger a manual `reflow()` to recalculate all cached positions.

```jsx
const { reflow } = useScrollRig()

useEffect(() => {
  heightChanged && reflow()
}, [heightChanged])
```

</details>

<details>
  <summary>Performance tips</summary>

- Use CSS animations whenever possible instead of JS for maximum smoothness
- On phones, meshes trail behind the page unless the canvas scrolls with it. Use `scrollWithPage="touch"`, see <a href="/docs/api.md#touch-and-other-native-scrolling">touch and other native scrolling</a>.
- Make sure you [read, understand and follow all performance recommendations](https://docs.pmnd.rs/react-three-fiber/advanced/pitfalls) associated with `React` and `three`

</details>

<details>
  <summary>How to catch events from both DOM and Canvas</summary>

Pass an element around the page as `eventSource`, as in <a href="#getting-started-">getting started</a>:

```jsx
import { useRef } from 'react'
import { GlobalCanvas } from '@14islands/r3f-scroll-rig'

function Root({ children }) {
  const page = useRef(null)
  return (
    <>
      <GlobalCanvas
        eventSource={page} // listen on the page instead of the canvas
        eventPrefix="client" // use clientX/Y for a scrolling page
      />
      <div ref={page}>{children}</div>
    </>
  )
}
```

R3F turns pointer events off on the canvas then, so the order of the layers doesn't matter. Without `eventSource` it does: a canvas in front of the page blocks your links, and meshes in a canvas behind the page get no events where the page covers them.

</details>

<details>
  <summary>Can I use R3F events in `ViewportScrollScene`?</summary>

Yes, events will be correctly tunneled into the viewport, if you pass an `eventSource` as described above.

</details>

<details>
  <summary>inViewportMargin is not working in CodeSandbox</summary>

The CodeSandbox editor runs in an iframe which breaks the IntersectionObserver's `rootMargin`. If you open the example outside the iframe, you'll see it's working as intended.

This is a known [issue](https://github.com/thebuilder/react-intersection-observer/issues/330#issuecomment-612221114).

</details>

<details>
  <summary>HMR is not working with UseCanvas children</summary>

This is a known issue with the `UseCanvas` component.

You can either use the `useCanvas()` hook instead, or make HMR work again by defining your children as top level functions instead of inlining them:

```jsx
// HMR will work on me since I'm defined here!
const MyScrollScene = ({ el }) => <ScrollScene track={el}>{/* ... */}</ScrollScene>

function MyHtmlComponent() {
  const el = useRef(null)
  return (
    <UseCanvas>
      <MyScrollScene el={el} />
    </UseCanvas>
  )
}
```

A similar [issue](https://github.com/pmndrs/tunnel-rat/issues/4) exists in `tunnel-rat`.

</details>

<details>
  <summary>Global render loop</summary>

The scroll-rig runs a custom render loop of the global scene inside r3f. It runs with priority `1000`.

You can disable the global render loop using `globalRender` or change the priority with the `globalPriority` props on the `<GlobalCanvas>`. You can still schedule your own render passes before or after the global pass using `useFrame` with your custom priority.

The main reason for running our own custom render pass instead of the default R3F render, is to be able to avoid rendering when no meshes are in the viewport. To enable this you need to set `frameloop="demand"` on the GlobalCanvas.

</details>

<details>
  <summary>Advanced - run frameloop on demand</summary>

If the R3F frameloop is set to `demand` - the scroll rig will make sure global renders and viewport renders only happens if it's needed.

Scrolling, layout changes and new props ask for a frame. Your own animations have to ask too, or they stand still until the next scroll. Call `invalidate()` in every `useFrame` while they run:

```jsx
import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'

function Spinner({ scale }) {
  const mesh = useRef(null)
  useFrame(({ invalidate }, delta) => {
    mesh.current.rotation.z += Math.min(delta, 0.05) // a pause counts as one long frame
    invalidate()
  })
  return (
    <mesh ref={mesh} scale={scale}>
      <planeGeometry />
    </mesh>
  )
}
```

react-spring needs <a href="/docs/api.md#rendering-on-demand">one extra line</a>.

To request global render call `requestRender()` from `useScrollRig` on each frame. `ScrollScene` will do this for you when the mesh is in viewport.

This library also supports rendering separate scenes in viewports as a separate render pass by calling `renderViewport()`. This way we can render scenes with separate lights or different camera than the global scene. This is how `ViewportScrollScene` works.

In this scenario you also need to call `invalidate` to trigger a new R3F frame.

</details>

<details>
  <summary>How to use post-processing</summary>

Post processing runs in a separate pass so you need to manually disable the global render loop to avoid double renders.

```jsx
<GlobalCanvas globalRender={false} scaleMultiplier={0.01}>
  <Effects />
</GlobalCanvas>
```

Run your render pass with a `useFrame` priority of 1 or higher. Scroll scenes and their children update at priority 0 when `globalRender` is off, so they are in place before your pass renders.

Note: `ViewportScrollScene` will not be affected by global postprocessing effects since it runs in a separate render pass.

</details>

<details>
  <summary>How can I wrap my UseCanvas meshes in a shared Suspense?</summary>

Please read the API docs on using [children as a render function](/docs/api.md#children-as-render-function) for an example.

</details>

# In the wild 🐾

- [14islands.com](https://14islands.com) by [14islands](https://14islands.com)
- [v3.14islands.com](https://v3.14islands.com) by [14islands](https://14islands.com)
- [Pluto.app](https://pluto-xr.netlify.app/) by [14islands](https://14islands.com)
- [Myriad.video](https://myriad.video/) by [14islands](https://14islands.com)
- [Neko Health](https://www.nekohealth.com/) by [14islands](https://14islands.com)
- ~~[Playgoals.com](https://playgoals.com/) by [14islands](https://14islands.com)~~
- [Goals studio](https://studio.playgoals.com/) by [14islands](https://14islands.com)
- ~~[Pluto dev portal](https://dev.pluto.app/) by [14islands](https://14islands.com)~~
- [Quantum Wallet](https://quantumwallet.tech/) by [14islands](https://14islands.com)
- [Metamask Learn](https://learn.metamask.io/) by [Antinomy Studio](https://antinomy.studio)
- [Lynxeye](https://lynxeye.com/) by [14islands](https://14islands.com)
- [Astra Nova](https://astranova.world/) by estudio/nk and [@juliperoncini](https://twitter.com/juliperoncini)
- [Axolot Games](https://www.axolotgames.com/) by [14islands](https://14islands.com)
- [Cartier 365](https://365ayearof.cartier.com/en/) by [14islands](https://14islands.com)
