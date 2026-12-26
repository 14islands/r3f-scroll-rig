# Scroll Rig · Specimen

A demo site for `@14islands/r3f-scroll-rig` 9 (the `develop` branch, npm tag `next`): an index and six long pages, one
per area of the library. Each page opens with a word that has a second side (DIV turns into BOX, IMG into TEX) and has
one long pinned scene. The sections after it show the values the rig hands to the canvas as live labels, so the site
works as a reference implementation.

```sh
yarn               # in the repo root first: the showcase builds against the library source
cd showcase
yarn
yarn dev           # http://localhost:5173
yarn build         # static site in dist/
```

The showcase has its own `yarn.lock`: it runs on R3F 9, React 19 and three 0.187, while the library tests on R3F 8. A
host like Vercel has to run `yarn` in the repo root as well.

- `yarn dev:npm` and `yarn build:npm` use the published package. Touch scrolling and two fixes below need the next
  release.
- `BASE_PATH=/some/path/ yarn build` builds for a sub path. Deep links need the host to serve `index.html` for
  unknown paths (the router is a small `history.pushState` wrapper in `src/router`).
- `?nocaveat` turns off `failIfMajorPerformanceCaveat`, for software WebGL in headless browsers.
- Keys: `g` toggles the column grid, `p` outlines the DOM proxies the canvas tracks. The header also switches WebGL off,
  which leaves a plain HTML page with native scrolling.

## Chapters

| Page         | Pinned scene                                                               | Shows                                                                                    |
| ------------ | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `/`          | The page tilts and splits into its HTML and its canvas                     | How a mesh follows an element, WebGL on and off                                          |
| `/tracking`  | Openings placed with CSS, one landscape behind all of them                 | `ScrollScene`, `scrollState`, `inViewportMargin`, `hideOffscreen`, `debug`, `useTracker` |
| `/materials` | A photo cut along its ridges and pulled apart in depth                     | `useImageAsTexture` with `srcset`, `ParallaxScrollScene`, `WebGLText`                    |
| `/viewports` | One model as elevation, axonometric, perspective and plan                  | `ViewportScrollScene`, `camera`, `orthographic`, `margin`, `hud`, pointer events         |
| `/motion`    | A billboard of turning prisms, driven by sticky progress                   | `SmoothScrollbar`, `useScrollbar`, `scrollTo`, `onScroll`, `StickyScrollScene`           |
| `/rendering` | A photo as 12,288 pins in one draw call                                    | `frameloop="demand"`, `globalRender={false}` with an `EffectComposer`, `UseCanvas`       |
| `/loading`   | The preload manifest as a bar chart, which turns into a wall of its photos | `PreloadAssets`, `usePreloader`, `useAsset`, `loadDeferred`, `compileScene`              |

## How it fits together

```
src/
  canvas/       GlobalCanvas setup, post-processing, tweens, shared per-frame state
  webgl/        canvas-side components, one file per pinned scene; word/ has the two-sided words
  components/   DOM side: Stage, WordStage, Word, Figure, ChapterSlot, chapter layout
  transitions/  TransitionController: curtain and hero transitions, scroll restore, theme
  chrome/       header, menu, HUD, grid overlay, loader
  pages/        one file per chapter, plus a folder with its pinned scene
  data/         chapters, traced ridges, image manifest (with byte sizes for the preloader)
```

**One canvas, behind the page.** `GlobalCanvas` is fixed behind the DOM with `pointer-events: none`. R3F listens on the
page wrapper instead (`eventSource` + `eventPrefix="client"`), so meshes in viewports still get hover and click events.
Every photo is a normal `<img>` that sets the layout and the alt text. With the canvas, the `<img>` is hidden with
`styles.hiddenWhenSmooth` and uploaded as a texture (`src/components/Figure.tsx`).

**Stages.** `<Stage>` is a tall area with a `position: sticky` screen inside. It hands its canvas scene a `stage` object
with the progress `p` and the position of the sticky screen, read every frame. Scenes start on the box of a real element
(`boxIn()` in `StageScene.tsx`) and leave from there, so the first frame matches the HTML.

**Words.** `slices.ts` cuts two letters into horizontal slices and keeps the part both silhouettes allow. From the front
the solid reads as the first letter, from the side as the second. Letter positions are measured from the DOM text.

**Render order.** The rig's own render pass is off (`globalRender={false}`) and an `EffectComposer` renders the scene at
priority 10 (`src/canvas/Post.tsx`). Viewports render after it at priority 11 with `hud`, which clears depth in their
rectangle, so post-processing doesn't paint over them.

**Frames on demand.** Nothing renders while nothing moves. Anything that changes the picture must ask for a frame:
`tween()` calls `invalidate()` (from `src/canvas/invalidate.ts`, which survives a failed WebGL start) until it's done, `useUI` does on every switch, and components that write uniforms from an
effect or a pointer event call it themselves. The frame counter in the bottom bar shows when the canvas is idle.

**Persistent meshes.** Each chapter has one image mesh that lives for the whole visit. The canvas mounts all six up front
with `<UseCanvas id="chapter:/path" dispose={false}>`, and DOM slots on the pages use the same `id` to take them over
with their own props (`src/components/ChapterSlot.tsx`). When the last slot unmounts, the mesh stays with
`inactive: true`.

**Page transitions.** `@14islands/react-page-transitions` runs the DOM side. By default twelve columns of a
`CurtainEffect` rise over the old page in the next page's colour. A link with `data={{ hero: path }}` skips the curtain
and carries that chapter's photo to the next page. `ChapterImage.tsx` keeps everything that decides which pixel of the
photo is where in one pose: position, size, scroll progress, parallax, zoom and grade. The pose is held while the old
page leaves and blended to the new slot on one clock, so the crop can't jump when the scroll position resets.

**Loading.** The chapter images are critical in a `PreloadAssets` manifest that lists byte sizes. The loader prints the
word of the first page in slices, and `usePreloader().progress` is how much of it is printed. It holds the last slices
until `compileScene()` is done, then turns the word to the front, where the page has its own copy in the same place.

**Touch.** Browsers scroll on another thread, so a fixed canvas always trails the page by a frame or more.
`scrollWithPage` on `GlobalCanvas` puts the canvas in the page: the browser moves both together, and each frame the rig
moves the canvas back to the viewport and redraws. `overscan` draws a strip above and below the screen for the frames in
between. Pinned stages and page transitions hold the canvas still with `holdCanvas()` (`src/canvas/hold.ts`). The page has
the same background color as the canvas, in case a flick outruns it. The landscape on the Tracking page has to stand still
while its openings scroll, so there the canvas cuts holes and the browser holds the photo behind it
(`src/pages/tracking/Windows.tsx`). Phones also get fewer slices, pins and prisms and a
lower pixel ratio (`src/hooks/device.ts`).

## Credits

Type: Inter Tight and Geist Mono (SIL Open Font License), via Fontsource.

Photos from [Unsplash](https://unsplash.com) under the Unsplash License. To swap them, replace the files in
`public/images`, keep the ids in `src/data/images.ts`, and refresh the byte sizes the preloader weighs progress with:

```sh
node -e "const fs=require('fs');const d='public/images/';fs.writeFileSync('src/data/sizes.json',JSON.stringify(Object.fromEntries(fs.readdirSync(d).sort().map(f=>[f,fs.statSync(d+f).size])),null,2)+'\n')"
```

| id                    | Photographer         | Unsplash photo                     |
| --------------------- | -------------------- | ---------------------------------- |
| `arch-lines`          | Amal K Raju          | `photo-1760284739389-8a833519d6a5` |
| `axel-towers`         | Joakim Nådell        | `photo-1527576539890-dfa815648363` |
| `oslo-white`          | Daniel Tafjord       | `photo-1582204468360-87025b378cc0` |
| `concrete-geometric`  | Jonas Gerlach        | `photo-1776514222617-cd3d0139c926` |
| `concrete-shadows`    | KC Shum              | `photo-1753238402854-11c711957a11` |
| `concrete-diagonal`   | set.sj               | `photo-1775873766049-f18ba1647b74` |
| `blacksand-fog`       | Jonas Degener        | `photo-1749800843099-83d0ee3d809e` |
| `blacksand-mountains` | Jonas Degener        | `photo-1750688650387-48fbdc7399b3` |
| `seashore-gray`       | Connor Dugan         | `photo-1520475178495-a8d5b36f1782` |
| `island-fog`          | Marcel Strauß        | `photo-1757075149676-2c4f19a090b9` |
| `mountain-fog`        | Stephen Coetsee      | `photo-1678267361423-dbe60452dc4e` |
| `water-mountains`     | Tj Holowaychuk       | `photo-1738574556434-60a48d6711a0` |
| `pine-aerial`         | Dan Otis             | `photo-1502252430442-aac78f397426` |
| `pine-dark`           | Viktorija Demjanenko | `photo-1789288880058-7b11dc1b086a` |
| `pine-hillside`       | Jay Mantri           | `photo-1418065460487-3e41a6c84dc5` |
| `pine-mist`           | Alex Kulikov         | `photo-1790000922028-006b5711c9a5` |
| `vase-grey`           | Mavis Hopper         | `photo-1787715746360-fec6df99f29c` |
| `dining-chairs`       | Salvador Godoy       | `photo-1793613345096-b32e36f6c921` |

The photo ids work as `https://images.unsplash.com/<id>`.
