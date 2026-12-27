# From symptom to cause

## Blank or missing

| What you see | Cause and fix |
| --- | --- |
| No canvas in a VM or a browser without GPU, the HTML fallback shows | WebGL on the CPU can count as too slow. `gl={{ failIfMajorPerformanceCaveat: false }}`, for tests only |
| Images are gone after the phone was locked or the page was in the background | The browser took the WebGL context. The rig sets `isCanvasAvailable` to `false` and shows elements hidden with `styles` until it's back. Elements you hide with your own CSS stay hidden: use `html:not(.js-global-canvas-error)` in the selector |
| After that, one effect stays empty while the rest is back | It lives in a render target of your own. Draw it again when `isCanvasAvailable` turns `true` |
| Neither mesh nor fallback without WebGL | `hasSmoothScrollbar` is still true. Check `isCanvasAvailable` too |
| Images are gone when the site doesn't mount `GlobalCanvas`, in a browser without WebGPU or with WebGL switched off | `styles.hiddenWhenSmooth` hides the element until the canvas fails or `SmoothScrollbar` is disabled, and a canvas that never mounted didn't fail. `html:not(.js-has-global-canvas) .my-image { visibility: visible }` |
| The canvas runs and nothing shows | A section, wrapper or `main` has an opaque background in front of it. Put the color on `<body>` |
| | The element has no height yet. Give it an `aspect-ratio` |
| | A sibling suspends and there's no `<Suspense>` around it inside the scene |
| Your own mesh only shows while something else is on screen | It never calls `requestRender()`. `ScrollScene` does it for its children, nothing else does |
| The image is there twice, or the original stays visible | Import `@14islands/r3f-scroll-rig/css` and put `styles.hiddenWhenSmooth` on the element |
| Texture is black, console says tainted or cross-origin | `crossOrigin="anonymous"` on the `<img>`, and CORS headers from the server |
| Your own shader draws nothing, and there's no error | The rig turns shader error checks off. Open the page with `?debug` |
| A `UseCanvas` with an `id` shows the content of the last page | The first one keeps the mesh, the next ones only change its props. Pass what differs as props on `<UseCanvas>` |
| `Cannot read properties of null` when leaving a page | Scenes outlive the DOM by a frame or two. Check `ref.current` in `useFrame` |

## Not updating

| What you see | Cause and fix |
| --- | --- |
| A button changes nothing until you scroll | `frameloop="demand"`: call `invalidate()` after writing uniforms, starting a tween or handling the pointer |
| An animation plays one frame and stops | Call `invalidate()` in every `useFrame` while it runs. From a global effect (`addEffect`) it only gets the current frame |
| A react-spring animation freezes partway, and goes on when you scroll | `@react-spring/three` calls `onChange` from a global effect, see the line above. `onChange: () => queueMicrotask(() => invalidate())` asks for the next frame |
| An animation jumps when it starts | `delta` contains the pause before it. `Math.min(delta, 0.05)` |
| New state or props don't arrive | Pass them on `<UseCanvas>`, see SKILL.md |
| A context is empty inside the canvas | It's another React tree. Read the context in the DOM component and pass the value as a prop |

## In the wrong place

| What you see | Cause and fix |
| --- | --- |
| Off after fonts, images or an accordion changed the page | The rig notices when the height of `<body>` changes. For anything else call `reflow()` from `useScrollRig()` |
| Off by a CSS transform | The tracker measures once and follows the scroll position. Animate the mesh, or a child of the tracked element |
| Everything 100 times too big or small | A constant without `scaleMultiplier`. Use the `scale` from the scene |
| Meshes stay where they were when the page loaded, and the page scrolls | There's no `SmoothScrollbar`. Mount it with `enabled={false}` for native scroll |
| `scrollTo()` scrolls the wrong thing, or meshes jump when a chat or a modal scrolls | Two scrollbars share the global state. The box often needs none: `overflow: auto` will do. Otherwise `updateGlobalState={false}` on the one in the box, and scroll it through its `ref` |
| Links and buttons can't be clicked | The canvas is in front of the page and catches the pointer. Pass an element around the page as `eventSource`, with `eventPrefix="client"`, as in `examples/SiteCanvas.tsx` |
| Meshes don't react to the pointer | The page covers the canvas, or it has `pointerEvents: 'none'` and no `eventSource`. Same fix |
| `StickyScrollScene` draws nothing or never sticks | The element, or a parent of it, needs `position: sticky` and a `top`. `bottom` and `left` aren't supported |
| Vertically off on phones only | `useThree().size` includes the overscan. Use `useWindowSize()` |
| A 3D object leans, or shows its side, away from the center of the screen | A 50 degree camera. `camera={{ fov: 20 }}` on `GlobalCanvas` |
| Light on a model changes while it scrolls | The light is inside the scene and moves with it, its target doesn't. Put lights in a child of `GlobalCanvas`, or use `ViewportScrollScene` |
| Flickering surfaces on a 3D model | Z-fighting, because 1px is 1 unit. `scaleMultiplier={0.01}` |
| A mesh sticks out of its element | `ScrollScene scissor` clips it. `margin` gives displacement some room |

## Moving wrong

| What you see | Cause and fix |
| --- | --- |
| Meshes trail the page on touch | The canvas is fixed. `scrollWithPage="touch"`, see touch.md |
| A background shakes on touch | It's drawn into a canvas that moves with the page. Leave `scrollWithPage` out if the canvas has nothing on elements there, or make the background with CSS |
| One thing jumps back and forth on touch, the rest is fine | It should stand still but is drawn into a canvas that moves. `useStickyScene()`, `holdCanvas()` or an `<img>` with `position: sticky`, see touch.md |
| Blinks when a section sticks or lets go | `scrollWithPage` is toggled, or `holdCanvas()` is called too late. `useStickyScene()` sets the range when it measures |
| A pinned scene jumps by a few px when it sticks or lets go | Something else holds another range at the same time, or the section changed height after it was measured. Remove your own `holdCanvas()`, call `reflow()` |
| A pinned animation is halfway when the section sticks | It reads `scrollState.progress`, which starts when the parent enters the screen. Use `scrollState.pinned` |
| White flash on a fast flick | The page color isn't the canvas color, or there's no `overscan` |
| Stutters in the first scroll past an image | It's uploaded to the GPU at that moment. `PreloadAssets`, or smaller images |
| Stutters when a scene first shows | Its shader compiles then. `compileScene()`, which needs a mounted `<PreloadAssets>`. three's own `compile()` skips hidden objects, and calling `preloadScene()` often makes it worse |
| Scroll feels heavy everywhere | Too many pixels: lower `dpr`. Then count draw calls |

## Color and post-processing

| What you see | Cause and fix |
| --- | --- |
| Photos look washed out or too contrasty | Tone mapping. `flat` on `GlobalCanvas`, or `toneMapped={false}` on the material. For your own shader: `texture.colorSpace = SRGBColorSpace` and `#include <colorspace_fragment>` at the end (`encodings_fragment` before three r154) |
| `EffectComposer` renders black, or twice | `<GlobalCanvas globalRender={false}>`, so the composer is the only one that renders |
| A `ViewportScrollScene` disappears behind the effects, or doesn't get them | It renders on its own. Give it a `priority` above the composer's and `hud`. Effects never apply to it |

## WebGPU

| What you see | Cause and fix |
| --- | --- |
| `.render() called before the backend is initialized` | `gl` has to be an async function that does `await renderer.init()` before it returns the `WebGPURenderer`. R3F 8 doesn't wait for it: use R3F 9 |
| A material draws nothing, `Material "ShaderMaterial" is not compatible` in the console | `WebGPURenderer` has no GLSL materials. Use a node material with TSL. `WebGLImage` from the powerups is a GLSL material too |
| `EffectComposer` from `postprocessing` doesn't work | It's made for `WebGLRenderer`. Use three's node-based post-processing with `<GlobalCanvas globalRender={false}>` |
| Meshes trail behind the page by a frame after a compute pass | The pass runs before the rig has moved its scenes. Give its `useFrame` a priority between 1 and 999 |
| Thousands of small instanced quads are slow | Each instance starts its own vertex batch on many GPUs. Draw one mesh with four vertices per particle and read the storage buffer with `vertexIndex` |
| A shader error at `If()`: a function that doesn't return a value | The callback returned the node of its last line. Give it braces: `If(x, () => { atomicStore(a, 0) })` |

## Loading

| What you see | Cause and fix |
| --- | --- |
| A preloaded asset loads again | The cache key is the loader class plus the URLs. drei uses the loaders of `three-stdlib`, so pass those classes to `PreloadAssets`. `useTexture([a, b])` and `useTexture(a)` are different entries |
| Progress jumps | Give the entries of the manifest a `size` in bytes |
| It's unclear what loads when | `recordAssets()` and `assetReport()` in development, see `docs/api.md` |

## Installing and building

| What you see | Cause and fix |
| --- | --- |
| `'BatchedMesh' is not exported from 'three'` | drei 9.95 and newer needs three 0.159. Update three, or stay on drei 9.78 to 9.94 |

## Look inside

- `?debug` in the URL turns on logging and shader errors.
- `<ScrollScene debug>` draws a box where the scene thinks the element is.
- `window.__r3f_scroll_rig` is the version that runs.
- `<html>` gets `js-has-global-canvas` when WebGL works, `js-global-canvas-error` when it failed, and `js-smooth-scrollbar-disabled` when `SmoothScrollbar` is off.
