# Browser test suite

End-to-end tests for the scroll rig in a real Chromium, with real wheel and keyboard input, real Lenis and real WebGL.
Use it as the baseline before changing the rig or upgrading Lenis, React, R3F or three.

```sh
yarn test:e2e                 # build the fixtures, start the server, run every spec
yarn test:e2e lockstep        # specs whose file name matches
yarn test:e2e -g "scissor"    # tests whose title matches
yarn test:e2e:dist            # same specs against the built package in dist/
yarn test:e2e:serve           # fixture server with rebuild on change, for poking at a page in a browser
```

Needs Node 18 or newer. On a fresh machine run `npx playwright install chromium` once.
WebGL runs on SwiftShader (CPU), so it works headless in CI without a GPU. The suite takes about a minute on 4 cores.

## How it works

`server.mjs` bundles the fixture app with esbuild and serves it. The rig is imported by its package name and
aliased to `src/` (or `dist/` with `RIG_TARGET=dist`), so the fixtures use the public API the way an app would.

Each test opens a scenario (`fixtures/scenarios/*.tsx`), configured with URL params, and drives it from the spec.
Runtime switches go through `__rig.set({...})`, which feeds `useControl()` in the fixtures.

The harness (`fixtures/harness.tsx`) hooks into the R3F loop:

- `addEffect` / `addAfterEffect` bracket every frame. Each frame record has `scrollY`, the Lenis position, draw calls,
  triangles, and every `gl.render` / `gl.clear` call with its scene, layer mask, viewport and scissor state.
- Alignment is measured by reading back the drawing buffer. Every `[data-gl]` element has a plane in a pure color.
  The harness scans a row and a column through the element and compares the colored run with `getBoundingClientRect()`.
  `ALIGN_TOLERANCE` is 1.5px: Chrome keeps `scrollY` on whole pixels while Lenis scrolls in fractions.
- The canvas uses `preserveDrawingBuffer: true` so frames can be read after the fact. The harness clears the buffer
  before the first draw of each frame to behave like a normal canvas.
- Requests to anything but localhost fail the test, and so do page errors and `console.error`.

The server also generates assets for the preloader specs: solid color PNG and uncompressed KTX2 files
(`/assets/solid/ff00ff-64x32.png|ktx2`), byte blobs (`/assets/blob-100000.bin`), a textured glTF quad
(`/assets/quad.gltf?image=solid/00ffff-32x32.png`) and the basis transcoder under `/basis/`.
Every asset takes `?delay=ms` (wait before the headers) and `?kbps=N` (stream the body at that rate), so specs control
the order and pace of responses. There is no Basis-compressed KTX2 sample: the transcoder files are fetched, but no
texture goes through it.

## Specs

| Spec              | Covers                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `lockstep`        | GL matches the DOM on every frame of wheel, keyboard, `scrollTo` (element, selector, offset, immediate), native, horizontal and `scrollInContainer` scrolling. First frame after idle moves less than a full step. Full scroll speed with frames slower than 10fps. No trailing frames after Lenis stops.                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `alignment`       | Alignment at rest and while scrolling for perspective, orthographic, `scaleMultiplier`, fov, camera distance, `frameloop="always"`, `globalRender={false}` and scissor. Window resize, reflow and layout changes that move an element into view.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `demand`          | No frames while idle. Frames per scroll match Lenis animation frames. `frameloop="always"`, resize and `scrollTo` from idle.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `drawcalls`       | One global pass whose draw calls equal the visible meshes at several scroll positions. No double render. `hideOffscreen`, scissor passes, `globalRender={false}`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `usecanvas`       | Prop tunneling (element child, function child, `useCanvas` setter, ScrollScene pass-through) without remounts. Persistent meshes with a shared `id`: resume on the next tracker, `dispose={false}` inactive state, shared instance during transitions, cleanup when the last user goes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `tracker`         | `useTracker` rect, bounds, position and scroll state against the DOM. `rootMargin`, `threshold`, `autoUpdate: false`, `useWindowSize`, `reflow()`, automatic reflow on body resize, `useScrollbar`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `viewport`        | ViewportScrollScene alignment for perspective, orthographic, margin and fov, also for scenes mounted after the canvas settled. GL viewport and scissor rects, `hud` depth clear, pointer events inside viewports.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `postprocessing`  | EffectComposer with `globalRender={false}`: output aligned, render target then screen pass, idle when not scrolling.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `render-api`      | `requestRender` layer masks, `preloadScene`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `touch`           | `scrollWithPage` and `overscan`: DOM and meshes aligned in every frame the browser shows during a touch swipe (screencast), and a fixed canvas that isn't. `holdCanvas`: no blink or offset where a sticky section starts and ends. Alignment, page length, runtime toggling, taps and sticky/parallax powerups with a canvas taller than the viewport.                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `powerups`        | ParallaxScrollScene, StickyScrollScene (also with `globalRender={false}` and an app render pass), WebGLImage, `useImageAsTexture` srcset and duplicates, WebGLText.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `scrollbar`       | SmoothScrollbar props (`config`, `locked`, `enabled`, `disablePointerOnScroll`, `updateGlobalState`, `scrollRestoration`, horizontal, function children), ref API, global `onScroll` subscription.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `scrollbar-entry` | The `/scrollbar` entry works without a canvas, `scrollTo` takes Lenis options, and its bundle contains no three.js or R3F.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `canvas`          | GlobalCanvas setup, `?debug`, CSS helper classes, fallback when WebGL is unavailable or its context is lost, and recovery, render function children.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `lifecycle`       | Canvas mounted after the scrollbar, scrollbar remount, toggling `enabled`, canvas unmount and remount.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `transitions`     | Out-in page transitions with `@14islands/react-page-transitions`, built like a production site: persistent meshes pre-rendered in the canvas and picked up by each page, Lenis stopped during the transition, scroll reset and back-navigation restore. Aligned in every frame, for `demand` and `always`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `skill`           | The examples of the agent skill (`skills/r3f-scroll-rig/examples`), copied by agents into real sites. On a desktop and on a phone: the meshes fill their elements, the pinned scene stays centered before, while and after it sticks, new props reach the canvas.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `preloader`       | `PreloadAssets`: `ready` waits for every critical asset (waves, late manifests), progress moves while a bare suspending scene holds back the canvas, deferred group starts after it, 404 reported in `errors`. Byte-weighted, monotonic progress. A mesh waiting for its asset stays hidden while others render. No second request through `useLoader`, `useTexture`, `useKTX2`, `useGLTF`. Array entries match `useTexture([a, b])`, and per-URL entries don't (duplicate textures and uploads). Textures uploaded before the first frame that draws them. Frame requested on arrival with `demand`. `recordAssets`: lists hook loads without glTF parts or transcoder files, warns, and its suggested manifest preloads everything with exact sizes. Flags late and unused assets. |

## Testing a dependency upgrade

Put the versions to try in a separate folder and point `E2E_OVERRIDES` at it. Every package in its `dependencies`
replaces the root one in the fixture bundle, without touching the repo's lockfile:

```sh
mkdir -p /tmp/r3f9 && cd /tmp/r3f9
npm init -y && npm i @react-three/fiber@9 react@19 react-dom@19 lenis@latest
cd - && E2E_OVERRIDES=/tmp/r3f9 yarn test:e2e
```

`GET /__versions` on the fixture server shows the versions that were bundled.

The latest stable stack (R3F 9.8, drei 10.7, three 0.187, React 19) passes the whole suite:

```sh
mkdir -p /tmp/latest && cd /tmp/latest
npm init -y && npm i @react-three/fiber@9 @react-three/drei@10 three@latest three-stdlib react@19 react-dom@19
cd - && E2E_PORT=4174 E2E_OVERRIDES=/tmp/latest yarn test:e2e
```

Use another `E2E_PORT` than a server that is already running: outside CI, Playwright reuses a server on the same port.

## Environment variables

| Variable        | Default |                                      |
| --------------- | ------- | ------------------------------------ |
| `E2E_PORT`      | `4173`  | Fixture server port                  |
| `RIG_TARGET`    | `src`   | `dist` tests the built package       |
| `E2E_OVERRIDES` |         | Folder with replacement dependencies |
| `E2E_DEV`       |         | Bundle React in development mode     |

## Type checking

The repo's TypeScript 4.9 can't parse the `@types/three` that drei installs. Use TypeScript 5:

```sh
npx -p typescript@5 tsc -p test/e2e
```
