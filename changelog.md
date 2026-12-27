# Changelog

## Unreleased

- Dependencies
  - Breaking: peer ranges name the tested majors: `@react-three/fiber` `^8.18.0 || ^9.8.0`, `@react-three/drei` `^9.78.0 || ^10.7.0`, `react` and `react-dom` `^18.2.0 || ^19.0.0`, `three` `>=0.144.0`. They were open-ended (`>=8.0.0` and so on), which also claimed R3F 10 and drei 11. CI runs the browser suite on the oldest stack (R3F 8.18, drei 9.78, three 0.144, React 18.2, Lenis 1.3.29) and on the latest (R3F 9.8, drei 10.7, three 0.187, React 19.3).
  - Fix (9.0.0-next.4): next.3 asked for drei 9.122 next to three 0.144. That drei needs three 0.159: it pulls in a `three-mesh-bvh` that imports `BatchedMesh`, so an app on an older three got build errors or warnings. The minimum is now drei 9.78. drei 9.95 and newer still needs three 0.159.
  - `lenis` `^1.3.29` (was `^1.1.9`). Before 1.3.29 a smooth scroll to a target ending in .5px never finished: `isScrolling` stayed `'smooth'` and a `demand` frameloop rendered every frame for good. Lenis stays a dependency, not a peer: the rig creates the instance and reads its internals, and the caret range already lets an app's lockfile pick any 1.x.
  - Breaking: `zustand` 5 (was 3). `useCanvasStore` and `usePreloader` are zustand 5 hooks. An equality function as second argument is ignored, a selector that returns a new object needs `useShallow` from `zustand/shallow`, and `subscribe(listener, selector)` is gone: listeners get `(state, prevState)`.
  - `react-intersection-observer` 11 (was 9). `useTracker` releases its observer on unmount, which v11 needs: without it a remounted tracker of the same element (canvas unmount and remount) got no initial entry and its mesh stayed hidden.
  - `suspend-react` 0.1.3 (was 0.0.8).
  - Removed `@juggle/resize-observer` (every supported browser has `ResizeObserver`), `query-string` (`?debug` is read with `URLSearchParams`) and `debounce`.
  - Removed `supports-webp`. It decoded a test image whenever the rig's module loaded, to decide whether `useImageAsTexture` adds `image/webp` to its `Accept` header. Every browser that fetches with `ImageBitmapLoader` (Chromium, Firefox 98+) decodes webp, so the header now always has it, also on a first request that started before the test finished.
  - Types are built with `@types/react` 19 and use `React.JSX.Element`. React 18 apps need `@types/react` 18.2.6 or newer, the first with `React.JSX`.
- WebGPU
  - New: the rig runs on three's `WebGPURenderer` (R3F 9, three r171 or newer). `gl` on `GlobalCanvas` takes a function that creates the renderer, async or not. It was spread into an object before, so a function was ignored. Tested on both of its backends, WebGPU and WebGL 2.
  - New: viewports and scissors of `ViewportScrollScene` and `ScrollScene scissor` are measured from the top edge on this renderer. The canvas is cleared once per frame, which `WebGPURenderer` doesn't do with `autoClear` off: a viewport left its last frame behind.
  - New: a lost GPU device shows the HTML version of the page, like a lost WebGL context.
  - The `debug` mesh is a `MeshBasicMaterial`, a `ShaderMaterial` doesn't work there.
  - New: `showcase-webgpu/`, a site where the images are made of sand that collides with the page's text.
- Coding agents
  - New: the package ships an agent skill (`skills/r3f-scroll-rig`): setup for Vite and Next.js, which component to use, examples to copy, and what goes wrong with the cause and the fix. The examples run in the browser test suite.
  - New: `skills/r3f-scroll-rig/scripts/check-scroll.mjs` scrolls a page like a finger or a wheel, and compares every screen the browser shows with the same position at rest. It reports meshes that lag, jump or blink, and saves the worst screens.
  - New: `docs/` is part of the package.
  - Docs (9.0.0-next.4): the README's quick start put the canvas over the page and links couldn't be clicked. It now passes an `eventSource`, which works for links and meshes, with the canvas in front of the page or behind it. New in the README: Vite, pages without WebGL, upgrading from 8, supported versions, TypeScript, animations with `frameloop="demand"`. New in `docs/api.md`: `useWindowSize`, `ParallaxScrollScene`, `WebGLImage`, `WebGLText`.
  - Docs: every example in the README parses now. New section on fallbacks without WebGL: `styles`, `@14islands/r3f-scroll-rig/css`, `onError`, the classes on `<html>`. Fixed: `toneMapped` (was `toneMapping`), the defaults of `inViewportMargin` and `rootMargin`, and when `useTracker` measures again. The advice to turn WebGL off on phones is gone.
- `PreloadAssets`, `usePreloader`, `useAsset`, `assetsReady` (experimental)
  - New: asset preloader that runs inside the `GlobalCanvas`. Takes a manifest of textures, KTX2, glTF and plain files in a critical and a deferred group, and gives an explicit `ready` signal with byte-based, monotonic progress. Failed assets are reported in `errors` and don't block `ready`.
  - Assets go through R3F's `useLoader` cache, so `useLoader`, `useTexture`, `useKTX2` and `useGLTF` get the preloaded object without a second request.
  - An entry can be an array of URLs, preloaded under the key `useTexture([a, b])` reads. With the preloader, single-URL hooks are enough: they find their asset in the cache and don't load one after the other.
  - KTX2: configures `detectSupport(gl)` and a self-hosted `transcoderPath` (no CDN default), and fetches the transcoder alongside the first textures.
  - Textures are uploaded with `gl.initTexture` on arrival. glTF shaders are compiled with `compileAsync` on three r158+.
  - `useAsset(url)` returns the asset or `undefined` without suspending, so a mesh waits for its own asset while the rest of the canvas renders.
  - Assets are registered right after `<PreloadAssets>` renders, not at its commit, so `progress` moves even while a suspending scene holds back the canvas.
  - New (9.0.0-next.2): `deferred="manual"` and `loadDeferred()` to start the deferred group after an intro. `compileScene()` compiles the shaders of the whole scene, hidden objects included. `configure(asset, gl)` gets the renderer. After `ready`, uploads are spread over animation frames.
  - Fix (9.0.0-next.2): `assetReport().unused` listed textures that reach a shader through an array uniform (`uniform sampler2D uTextures[4]`) as unused.
  - New: `recordAssets()` / `assetReport()` (development): record every URL three.js loaders start, warn about assets missing from the manifest, list listed assets nothing rendered, and suggest a manifest with groups and sizes.
  - Docs: moving from hooks to a manifest, the order of events, and three ways to structure scenes (Suspense per scene, `useAsset`, gate on `ready`).
  - Tested with R3F 8 / three 0.144 and R3F 9.8 / drei 10.7 / three 0.187 / React 19. See `docs/api.md`.
- `SmoothScrollbar`
  - Fix (9.0.0-next.4): the scrollbar was thrown away and made again when the canvas mounted, on every page load. Children rendered through its function child mounted twice, often the whole page. It now keeps its Lenis instance and only changes the loop that runs it, also when the canvas unmounts or a smooth scroll is under way.
  - Fix (9.0.0-next.4): with two scrollbars on a page, the one that took over `useScrollbar()` depended on when the canvas mounted. A chat next to a page scrollbar stopped scrolling to its end. The scrollbar that mounted last now has it, and the one before it gets it back when that one unmounts.
  - Fix (9.0.0-next.4): unmounting a scrollbar with `updateGlobalState={false}` removed the `js-smooth-scrollbar-*` classes of the page's scrollbar from `<html>`.
  - Docs: `updateGlobalState` and several scrollbars.
  - Fix: smooth scroll stopped after one frame with `frameloop="demand"` on `@react-three/fiber` >= 8.17 (incl. v9). Since 8.17, `invalidate()` from a global effect only requests the frame being rendered. The next Lenis frame is now requested from `useFrame` by a new internal `ScrollbarFrameloop` component in `GlobalCanvas`.
  - Fix: first frame after the R3F loop was idle jumped straight to the scroll target. Lenis now advances one 60Hz frame instead of the whole idle time.
  - Fix (9.0.0-next.1): that idle check treated every frame slower than 100ms as idle, so on a slow device (under 10fps while scrolling) Lenis advanced 1/60s per frame and scrolling crawled. A gap only counts as idle if Lenis was at rest after the previous frame. Found on the Cartier site under software WebGL: a wheel scroll took over 20s to settle instead of 0.9s.
  - Fix: `scrollTo()` (from `useScrollbar` or the ref) now starts the frameloop if it was idle. Before, a smooth `scrollTo` never moved while the loop was idle.
  - Fix: TypeScript: `scrollTo(target, options)` from `useScrollbar` takes Lenis' scroll options (`offset`, `immediate`, `duration`, `lock`, `onComplete`...). They were always passed on, but the type only allowed one argument.
  - Fix: `onScroll` subscribers get the current scroll directly instead of re-emitting to every listener (N subscribers caused N² callbacks on mount).
  - Fix: `scrollInContainer` no longer mutates the `config` prop, and no longer passes `smoothTouch`, which Lenis 1.1 removed.
  - Fix: `scrollInContainer` with `disablePointerOnScroll` only scrolled on the first wheel event. Lenis listened on the body, which stops receiving wheel events once `<html>` has `pointer-events: none`. It now listens on `window`.
- `GlobalCanvas`
  - Docs: rendering on demand, and why a react-spring animation freezes partway with it.
  - Fix: unmounting the canvas left `isCanvasAvailable` set, so `SmoothScrollbar` kept waiting for R3F frames and the page stopped scrolling. Unmount now resets it and removes the `js-has-global-canvas` class.
  - Fix: when the browser took the WebGL context away (phones do it to pages in the background), the canvas went empty and the elements it replaces stayed hidden. `isCanvasAvailable` is now `false` until the context is back, and elements hidden with the rig's CSS classes show. Smooth scroll goes on with the same Lenis, and children of `GlobalCanvas` stay mounted.
  - Fix: after the context came back, the canvas stayed empty until the next scroll with `frameloop="demand"`. A frame is now requested.
  - New: `scrollWithPage="touch"` turns `scrollWithPage` on for touch devices only, with an `overscan` of 0.25 unless you set your own. The device is read once, before the first frame, and it works with server rendering. `scrollWithPage` stays off by default.
  - Fix: with `scrollWithPage` and no `SmoothScrollbar` on the page, native scrolling requested no frames with `frameloop="demand"`, and the canvas scrolled off the screen. It now requests them itself.
  - New: `scrollWithPage` keeps meshes on their DOM elements during native scrolling (touch, keyboard, dragging the scrollbar). The browser scrolls the page before the main thread draws the meshes, so on a fixed canvas they trail behind: up to 100px in our tests with 60ms frames. With `scrollWithPage` the canvas is part of the page and sits at the scroll position it was drawn for, so the browser moves both together.
  - New: `holdCanvas(owner, { start, end })` holds a `scrollWithPage` canvas still together with a `position: sticky` element. The browser stops and releases both at once, so meshes don't jump at the edges of the sticky section.
  - New: `overscan` draws the canvas past the top and bottom of the viewport, a fraction of its height, so a fast flick with `scrollWithPage` doesn't show the canvas edge. `useWindowSize`, trackers, viewports, scissors, the sticky and parallax powerups and pointer events (`eventPrefix="client"`) account for it.
- `UseCanvas` / `useCanvas`
  - Fix: with R3F 9 and `frameloop="demand"`, a tunneled prop that the child uses in an effect (to set a uniform, for instance) didn't show until the next scroll. R3F 9 only requests a frame for props it applies to three.js objects itself. Changing the canvas children now requests one.
  - Fix: with several users of one `id` (a mesh pre-rendered in the `GlobalCanvas` children plus one on each page), the props of whichever user updated last won. A re-render of the pre-rendered user (a new `track={{}}`) took the mesh away from the page, and on a direct page load the canvas mounted last and its user won from the start. Each user now keeps its own props: users on the page override users inside the canvas, then the most recently mounted user wins. See "Render Props" under `UseCanvas` in `docs/api.md`.
  - Fix: a new user of an already mounted `id` passes its props to the child in the same commit. Before, it waited for the next effect.
  - The store's `renderToCanvas`, `updateCanvas` and `removeFromCanvas` take an optional user instance. Calls without one act on the newest user, as before.
- `ScrollScene`
  - Fix: `scissor` mode rendered nothing. `renderScissor` was called with `portalScene` instead of `scene`.
  - Fix: with `frameloop="demand"`, a mesh could stay hidden or in its old place when the element moved without scrolling (layout change, reflow, resize, jump). Visibility and position changes now request a frame.
  - Fix: TypeScript: unknown props are allowed (they were always passed to the children).
  - Fix: with `globalRender={false}`, children got `priority` 1 while the scene itself updated at 0. A `StickyScrollScene` then placed its mesh after the app's render pass at priority 1 (an `EffectComposer`), one frame late: the mesh lagged behind the sticky element while scrolling. Children now get the priority the scene runs at, 0 without the global render.
- `ViewportScrollScene`
  - Fix: same missing frame requests as `ScrollScene` on visibility and tracker changes.
  - Fix: with R3F 9, a scene mounted after the canvas had settled (a page transition, content that loads late) kept the size of its first render, 0x0, and the camera didn't fit the element. R3F 9 only passes a portal's `size` on when the canvas store changes. The scene now sets its size when the tracker measures the element.
  - Fix: TypeScript: unknown props are allowed.
- `GlobalRenderer`
  - Fix: when the last visible mesh hid (offscreen, or an inactive persistent mesh), its last image stayed on the canvas. One more frame is now rendered to clear it.
- `useStickyScene`
  - New: tracks an element that is `position: sticky`, or inside of one. Gives its position on screen and `scrollState.pinned`, 0 when it sticks and 1 when it lets go, and holds a `scrollWithPage` canvas in between. Pass the result as `tracker` to a `ViewportScrollScene` for a pinned scene with its own camera, or to a `ScrollScene` for each mesh of a pinned section.
  - New: `ScrollScene` and `ViewportScrollScene` take a `tracker`.
- `useScrollRig`
  - Fix: TypeScript: `reflowCompleted` was returned but missing from the type.
- `StickyScrollScene`
  - New: holds a `scrollWithPage` canvas itself while the element sticks, and lets go when it unmounts. `hold={false}` turns it off. Remove your own `holdCanvas()` for the section.
  - New: `scrollState.pinned`, 0 when the element sticks and 1 when it lets go. `scrollState.progress` is still the progress of the parent.
  - New: `track` can be an element inside of the sticky one.
  - Fix: the mesh was off, or not drawn at all, when the parent had no `position`, was `position: absolute` with a `top`, or had padding or other content above the sticky element. All of these work now, and the parent doesn't need a `position` anymore.
  - Fix: the mesh was centered on the parent horizontally. It now follows the sticky element's horizontal offset.
- `WebGLImage`
  - Fix: the mesh ignored the `scale` prop and rendered 1x1px.
  - Fix: with `frameloop="demand"`, the image only appeared on the next scroll after loading.
  - Fix: TypeScript: `invalidateFrameLoop` is optional, and builds with newer `@types/three`.
- Tests
  - Browser test suite in `test/e2e` (Playwright + Chromium): scroll lockstep, alignment, demand rendering, draw calls, prop tunneling, persistent meshes, page transitions (`@14islands/react-page-transitions`), post-processing, powerups, scrollbar API and lifecycle. Run with `yarn test:e2e`, see `test/e2e/README.md`.
- `GlobalRenderer` / `requestRender`
  - Perf: render requests are tracked as a layer bitmask outside the zustand store. Before, the store was updated every frame, which re-ran every `useCanvasStore` selector in the app.
  - Breaking (internal): `globalRenderQueue` and `clearGlobalRenderQueue` were removed from the store.
- `useWindowSize`
  - Perf: all hook instances share one ResizeObserver instead of one per tracker, and it's no longer recreated on every resize.
- `useImageAsTexture`
  - Fix: `premultiplyAlpha` option is typed as `PremultiplyAlpha` (build failed with newer `@types/three`).
  - Fix: two `<img>` with identical props (the same photo twice on a page) crashed the canvas with "Maximum call stack size exceeded". The cache key was compared with a deep equal, which followed the first image into React's fiber tree.
- Package
  - Fix (9.0.0-next.4): TypeScript: `scale`, `position` and other `vec2`/`vec3` values were `any` in apps that use next.3. TypeScript 5.5+ had dropped the reference to the file that declares them.
  - Fix: TypeScript found no types for `@14islands/r3f-scroll-rig/scrollbar` (TS7016 with `moduleResolution: "bundler"`, TS2307 with `"node10"`). The `./scrollbar` export pointed `types` at `dist/scrollbar/index.d.ts`, but the build emits `dist/src/scrollbar/index.d.ts`. (#61)
  - Fix: `scrollbar/package.json` and `powerups/package.json`, read by resolvers that ignore `exports`, pointed `main` and `module` at files the build doesn't emit. Their own `exports` fields pointed inside their folders and are removed: only the root `exports` applies.
  - Known issue: with `moduleResolution: "node16"` or `"nodenext"` no entry is typed. The `.d.ts` files use relative imports without extensions, and their types are ESM-only.
  - Tests: `yarn test:package` packs the package and type-checks every entry from the tarball with the `bundler` and `node10` resolutions. It checks the declarations themselves too, which `skipLibCheck` hides from an app. It also checks that every path in the manifests is in the package. Runs in CI.

## v8.15.0

- `useWindowSize`
  - Feat: export added
- `StickyScrollScene`
  - Fix: better sticky area calculation when reloading while scrolled down

## v8.14.0

- `SmoothScrollbar`
  - Feat: now using `lenis` import
- `preloadScene`
  - Feat: Switched to object literal for arguments to match other render API functions
  - Fix: `scene` and `camera` props are now optional
- `UseCanvas`
  - Fix: `id` prop is now passed to the child
- `powerups` add type declaration

## v8.13.0

- `ScrollScene` improved portal support
- `StickyScrollScene` improvements

## v8.12.0

- Upgrade `@studio-freight/lenis` to `v1.0.23`
- `SmoothScrollbar`
  Passing in children is now obsolete and not needed. The only reason was to set `pointer-events: none` on the children while scrolling. We now do this directly on `doucment.documentElement`.
  This change makes it easier to dynamically import and conditionally render the scrollbar to split the bundle.

## v8.11.0

- Upgrade `@studio-freight/lenis` to `v1.0.16`

## v8.10.0

- Upgrade `@studio-freight/lenis` to `v1.0.10`

- `GlobalCanvas`
  - Add back: `as` props to allow changing the default R3F Canvas component. Prep work for supporting custom tree shaked canvas or perhaps react-three-offscreen in the future

## v8.9.0

Simplify render logic and improve camera controls.

- `ViewportScrollScene`

  - Feat: now uses portal state enclave for camera so you can use OrbitControls or pass in a custom camera as a child.
  - Feat: No longer clears depth by default
  - Feat: added `hud` prop to clear depth
  - Feat: aadded `camera` prop to allow overriding default camera settings
    - specifying `fov` will calculate distance to match the DOM
  - Removed `renderOrder` - can be set manually on children instead

- `ScrollScene`

  - Removed `renderOrder` - can be set manually on children instead

- `GlobalCanvas`

  - Fix: make sure `viewport` is correct after resize when using default perspective camera
  - Feat: `camera` prop now allows overriding `fov`. If `fov` is specified, the camera distance will be calculated to match DOM size.
  - Feat: Default camera FoV now set to 50
  - Removed: `globalClearAlpha` - can be controlled by other useFrames with higher or lower priority instead
  - Removed: `as` - always renders as a default R3F Canvas. `react-xr` no longer uses VRCanvas and ARCanvas.

- `useImageAsTexture`

  - Fix: better support for next/image loading="lazy"

- `SmoothScrollbar`
  - Fix: make sure binding an onScroll callback fires an initial scroll event

## v8.8.0

Added some properties to help support having multiple SmoothScrollbar on the page at the same time. The usecase is to open a Modal on top of the current page which also needs to be smooth scrolled.

- `useTracker`

  - Added `wrapper` option to get initial scroll offset from DOM element instead of the window object.
  - Added `scroll` prop to `update({ scroll })` to update tracker with custom scroll state. Useful when having a secondary scrollbar mounted.

- `SmoothScrollbar`
  - Added `onScroll` prop to register a scroll event callback.
  - Added `updateGlobalState` prop. True by default. Set it to false to disable updating the global scroll state. Useful when having a secondary scrollbar mounted.

## v8.7.0

- `scrollInContainer`

  - Feat: Added experimental `scrollInContainer` prop which scrolls inside the body element instead of the default window. This can be used to avoid scrolling away the URL bar on mobile. It also enables the `smoothTouch` setting in Lenis which emulates scroll using touch events.

- `useTracker`
  - Fix: Matches height of canvas element instead of window.innerHeight if possible. (Fixes position problems on mobile where canvas is 100vh)

## v8.6.0

- All files converted to TypeScript

## v8.5.0

- Fixed SSR warnings by replacing `uesLayoutEffect` with `useIsomorphicLayoutEffect`

- `GlobalCanvas`

  - removed `loadingFallback`
  - children can now be a render function (optional). It accepts the global canvas children from useCanvas as a single parameter. This can be used to add suspense boundaries.

  ```jsx
  <GlobalCanvas>
    {(globalChildren) => (
      <Suspense fallback={null}>
        {globalChildren}
        <AnotherPersistentComponent />
      </Suspense>
    )}
  </GlobalCanvas>
  ```

- `useImageAsTexture`

  - Added WebP Accept header to fetch request if supported by brower
  - Notifies the DefaultLoadingManager that something is loading while waiting for the DOM image load.

- Added global css with classes that can hide DOM elements when canvas is active
  `import "@14islands/r3f-scroll-rig/css";`

- Global export `styles` added to access CSS class names from Javascript.

```jsx
import { styles } from '@14islands/r3f-scroll-rig'

function Component() {
  return <div className={styles.hidden}>I will be `visibility: hidden` if WebGL is supported</div>
}
```

- Removed `useCanvasRef` - use exported classnames and global CSS to hide elements via SSR instead to avoid FOUC

- `SmoothScrollbar`

  - Replaced global html classname `js-has-smooth-scrollbar` with two classes: `js-smooth-scrollbar-enabled` and `js-smooth-scrollbar-disabled`

- `useCanvas` - improved option `dispose:false` to keep unused meshes mounted. Now passes an `inactive` prop to the component which is true if no hook is using the mesh.

- `useTracker` - new call signature
  - first argument is always the DOM ref
  - second argument is the optional config settings for the IntersectionObserver

## v8.4.0

- `GlobalCanvas`
  - `children` can now be a render function which accepts all global children as a single argument. Can be used if you need to wrap all canvas children with a parent.

## v8.3.0

- `useTracker` hook

  - Added `autoUpdate` configuration which decides if the tracker automatically updates on scroll events. True by default.
  - The `update` callback will now always recalculate positions even if element is outside viewport in case user wants to turn off autUpdate and take control.

- `SmoothScrollbar`
  - Added `horizontal` prop

## v8.1.0

- `useTracker` hook

  - Added `threshold` prop which can used to customize the underlying Intersection Observer of the tracked DOM element

- `ScrollScene` and `ViewportScrollScene`
  - Added `inViewportThreshold` prop which is passed to `useTracker` as `threshold`

## v8.0.0

Complete refactor with focus on reducing complexity.

Now uses mostly R3F defaults and `<GlobalCanvas>` accepts all R3F Canvas props.

Advanced use-cases are enabled only when setting `frameloop="demand"` - so most users won't have to worry about this.

### New peer deps:

- @react-three/fiber `">=8.0.0"`
- Three.js `>=0.139.0` is now required for colorManagement

### New features

- Started adding typescript
- Uses `https://github.com/studio-freight/lenis` scrollbar
- New hook `useTracker` that tracks DOM elements - refactored `ScrollScene` and `ViewportScrollScene` to use this internally.
- New hook `useCanvasRef` which can be used to hide tracked DOM elements when the canvas is active.
- New hook `useImageAsTexture` which loads images from the DOM and suspends via useLoader. Replaces the old `useImgTagAsTexture` which did not suspend properly and was more of a hack.

### Breaking Changes:

- Removed `useImgTagAsTexture`. Use `useImageAsTexture` instead.
- `ScrollScene` and `ViewportScrollScene`

  - Renamed `el` prop to `track`
  - `inViewportMargin` is now a string and maps to IntersectionObserver `rootMargin`
  - Removed `lerp`, `lerpOffset`. Uses the SmoothScrollbar position directly.
  - Removed `setInViewportProp` prop. Instead uses IntersectionObserver to always set `inViewport` prop.
  - Removed `updateLayout` - relac position using the `reflow()` method from `useSrcollRig()` instead.
  - Removed `positionFixed` - suggest implementing manually in some other way using `useTracker`.
  - Removed `autoRender` - suggest implementing manually in a custom component using `useTracker`.
  - Removed `resizeDelay`
  - Removed `hiddenStyle` - use `useCanvasRef` instead to control how tracked DOM elements are hidden.

- `VirtualScrollbar` and `HijackedScrollbar` removed. Use `SmoothScrollbar` instead which is similar to the old hijacked version.
- `GlobalCanvas`

  - Removed `config` prop and added individual props instead:
    - Added `debug` to turn on shader compile errors and show console.logs
    - Added `scaleMultiplier` to control viewport units scaling
    - Added `globalRender` - enable/disable built-in render loop
    - Added `globalPriority` - enable/disable built-in render loop
    - Added `globalAutoClear?: boolean` to control if `gl.clearDepth()` is called before render in global render loop. Default `false` - render as HUD on top of viewports without clearing them.
    - Added `globalClearDepth?: boolean` to control `gl.autoClear` in global render loop. Default `true`.
  - Renamed `fallback` property to `loadingFallback` for global Suspense fallback as R3F Canvas already has a prop with this name

- examples/ folder removed
- added new import target `@14islands/r3f-scroll-rig/powerups` with useful helpers - might become separate repo later

## v7.0.0

- update to R3f v7
- Enables autoRender by default if frameloop="always"

## v6.0.0

- Updated to R3F v6 api.

## v2.1.0

### ViewportScrollScene, ScrollScene, ScrollDomPortal

- `lerpOffset` is now a factor that is multiplied with the lerp instead of added. Default value is now `1` instead of `0`.

## v2.0.0

Breaking upgrade. Simplify and remove as much as possible.

- `requestFrame` is now removed. please use `invalidate` to trigger useFrame
- global render pass now run with priority `1000`
- `renderFullscreen` has been renamed to `requestRender` - use this to trigger a global render pass.
- `renderScissor` and `renderViewport` now renders immediately. use `useFrame() priority` to render before or after global render
- `preloadScene` now runs with priority `0`
- `ScrollScene` and `ViewportScrollScene` runs with priority `1` by default
- `ScrollScene` and `ViewportScrollScene` now accepts a `priority` prop to change the `useFrame` priority.
- all `pause` and `suspend` logic has been removed

## v1.11.0

Added `stdlib` export target with the following reusable components:

- WebGLText
- WebGLImage
- ParallaxScrollScene
- StickyScrollScene

E.g. `import { StickyScrollScene } from '@14islands/r3f-scroll-rig/stdlib`

## v1.10.0

### GlobalCanvas

- Added back Stats component. `fps` config and querystring now works again

### HijackedScrollbar

- New experimental scrollbar with animates `window.scrollTo` instead of translating sections with CSS.

## v1.9.21

### ScrollDom (Experimental)

- Removed. Consider using `ScrollPortal` or use `drei`'s `HTML` component instead.

### ScrollDomPortal

- Removed `framer-motion` dependency.

### ViewportScrollScene

- Removed `framer-motion` dependency.

### VirtualScrollbar

- Removed `framer-motion` dependency.

### ScrollScene

- Removed experimental `softDirection`
- Removed `framer-motion` dependency.

## v1.9.17

### GlobalCanvas

- Added config option `subpixelScrolling` that affects ScrollScene. If false, the scroll poition will be rounded to an integer (browsers usually do this with normal scroll)

## v1.9.13

### ScrollDomPortal

- `portalEl` now needs to be passed as an argument. GlobalCanvas no longer provides a default portal.

## v1.9.12

### GlobalCanvas

- `antialias` and `depth` are now `true` by default.
- `VirtualScrolbar` now uses same lerp & restDelta as Canvas components

## v1.9.0

### GlobalRenderer

- No more automatic switching between global vs scissor renders. To make it more predictable, scissor passes are always rendered if requested.

### ScrollScene

- `scissor` is now false by default

## v1.8.0

### VirtualScrollbar

- New prop `scrollToTop` (false by default) to automatically scroll to top of page when scrollbar mounts. (used to be true by default)

## v1.7.1

### GlobalRenderer

- `gl.autoClear` is now only turned off if we have viewports renderering before main global render call. This fixes background alpha glitch on Oculus browser and WebXR clearing issues.

## v1.7.0

### GlobalCanvas

- New property `as` to support rendering the global canvas as a `VRCanvas` for instance.

## v1.6.0

### ViewportScrollScene

- `PerspectiveCameraScene` renamed to `ViewportScrollScene` with optional property `orthographic` to switch between orthographic and perspective cameras. Both are scaled to fit the viewport exactly.

### GlobalCanvas

- Uses custom cameras for global `scaleMultiplier` to work properly. Bypasses all built-in @react-three/fiber camera logic. Property `orthogonal` is used to select which camera.
- added `fps` setting to the `config` propery which overrides scroll-rig config Querystring value for `fps` and `debug` override this config.
- Default pixelRatio scaling can now be turned off with `config={{autoPixelRatio: false}}`
- turned stencil buffer on by default (not sure disabling did anything good for perf anyway)
- removed gl properties `preserveDrawingBuffer: false` and `premultipliedAlpha: true` that are default in threejs anyway to simplify

## v1.5.0

### ScrollScene

- Deprecated `layoutOffset` and `layoutLerp`. Should be implemented by child component.

## v1.4.0

### ScrollScene

- Deprecated `state` prop passed to child. Replaced by `scrollState`

### PerspectiveCameraScene

- Deprecated `state` prop passed to child. Replaced by `scrollState`
- Accepts `scaleMultiplier` prop which overrides global setting

## v1.3.0

### GlobalCanvas

- `config` propery which overrides scroll-rig config. Props that might be useful to change are `debug`, `scaleMultiplier`, `scrollLerp`.
- `scaleMultiplier` config added which affects PerspectiveCameraScene and ScrollScene scaling. Used to scale pixels vs viewport units (1 by default, i.e. 1px = 1 viewport unit). Suggest using `0.001` for perspective scenes to avoid depth buffer sorting issues etc. (1000px == 1 viewport unit)

### ScrollScene

- Scale scene using global `config.scaleMultiplier`

### PerspectiveCameraScene

- Scale scene using global `config.scaleMultiplier`

### ResizeManager

- Fix broken resize logic under some race conditions

## v1.2.0

### GlobalRenderer

- Viewport scenes can now renderOnTop to render after global queue
- depth is no longer disabled
- config.fbo is removed, implement in your app instead
- `renderScissor`is deprecated

### PerspectiveScrollScene

- Uses `createPortal` instead of nested scene and all of its problems (sweet!)
- New prop `renderOnTop` to render after global render

## v1.0:

### GlobalCanvas

- WebGL 2.0 by default
- `resizeOnHeight` added to GlobalCanvas (default true)

### ScrollScene

- `live` flag is now called `updateLayout`
- `getOffset` -> `layoutOffset`
- `scene` prop passed to children is no longer a ref

### PerspectiveScrollScene

- Uses `createPortal` instead of nested scene and all of its problems (sweet!)

GlobalRenderer

- colorManagement=true + gl.toneMapping = NoToneMapping to match hex with DOM

### ResizeManager

- `resizeOnWebFontLoaded` added to ResizeManager
