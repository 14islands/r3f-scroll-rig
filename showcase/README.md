# Scroll Rig · Specimen

A demo site for `@14islands/r3f-scroll-rig` 9 (the `develop` branch, npm tag `next`). Six long pages, one per area of
the library, with page transitions between them. Every page shows the values the rig hands to the canvas as live labels,
so it doubles as a reference implementation.

```sh
cd showcase
yarn
yarn dev           # http://localhost:5173
yarn build         # static site in dist/
```

The showcase has its own `yarn.lock`: it runs on R3F 9, React 19 and three 0.187, while the library tests on R3F 8.

- `yarn dev:src` aliases the rig to the library source in the repo root, so library changes show up live. Run `yarn`
  in the repo root first.
- `BASE_PATH=/some/path/ yarn build` builds for a sub path. Deep links need the host to serve `index.html` for
  unknown paths (the router is a small `history.pushState` wrapper in `src/router`).
- `?nocaveat` turns off `failIfMajorPerformanceCaveat`, for software WebGL in headless browsers.
- Keys: `g` toggles the column grid, `p` outlines the DOM proxies the canvas tracks. The header also switches WebGL off,
  which leaves a plain HTML page with native scrolling.

## Chapters

| Page         | Shows                                                                                                     |
| ------------ | --------------------------------------------------------------------------------------------------------- |
| `/`          | Contents. Each row has a persistent thumbnail mesh that flies to the next page as its hero.               |
| `/tracking`  | `ScrollScene`, `scrollState`, `inViewportMargin`, `hideOffscreen`, `debug`, DOM `useTracker`              |
| `/materials` | `useImageAsTexture` with `srcset`, `styles.hiddenWhenSmooth`, `ParallaxScrollScene`, `WebGLText`          |
| `/viewports` | `ViewportScrollScene`: own scene and lights, `camera`, `orthographic`, `margin`, `hud`, pointer events    |
| `/motion`    | `SmoothScrollbar`, `useScrollbar`, `scrollTo`, `onScroll`, `StickyScrollScene`                            |
| `/rendering` | `frameloop="demand"`, `globalRender={false}` with an `EffectComposer`, `useCanvas`, `UseCanvas` with `id` |
| `/loading`   | `PreloadAssets`, `usePreloader`, `useAsset`, `loadDeferred`, `compileScene`                               |

## How it fits together

```
src/
  canvas/       GlobalCanvas setup, post-processing, tweens, shared per-frame state
  webgl/        canvas-side components: ImagePlane + ImageMaterial, chapter meshes, viewport scenes, text
  components/   DOM-side: Figure, ChapterSlot, chapter layout, demo controls
  transitions/  TransitionController: curtain and hero transitions, scroll restore, theme
  chrome/       header, HUD, grid overlay, loader
  pages/        one file per chapter
  data/         chapters, image manifest (with byte sizes for the preloader)
```

**One canvas, behind the page.** `GlobalCanvas` is fixed behind the DOM with `pointer-events: none`. R3F listens on the
page wrapper instead (`eventSource` + `eventPrefix="client"`), so meshes in viewports still get hover and click events.
Every photo is a normal `<img>` that sets the layout and the alt text. With the canvas, the `<img>` is hidden with
`styles.hiddenWhenSmooth` and uploaded as a texture (`src/components/Figure.tsx`).

**Render order.** The rig's own render pass is off (`globalRender={false}`) and an `EffectComposer` renders the scene at
priority 10 (`src/canvas/Post.tsx`). ScrollScenes move their meshes at priority 0 when the global render is off, but they
pass `priority` 1 to their children, and `StickyScrollScene` positions its mesh there. A composer at priority 1 draws the
sticky mesh one frame late, and with `frameloop="demand"` that stale frame stays on screen once scrolling stops.
ViewportScrollScenes render after the composer at priority 11 with `hud`, which clears depth in their rectangle, so
post-processing doesn't paint over them.

**Frames on demand.** Nothing renders while nothing moves. Anything that animates must ask for frames: `tween()` in
`src/canvas/tween.ts` calls `invalidate()` until it's done. `ChapterImage` also invalidates when `inViewport` changes,
because the IntersectionObserver can report after Lenis stopped requesting frames. The HUD frame counter shows when the
canvas is idle.

**Persistent meshes.** Each chapter has one image mesh that lives for the whole visit. The canvas mounts all six up front
with `<UseCanvas id="chapter:/path" dispose={false}>` (priority 0 inside the canvas), and DOM slots on the pages use the
same `id` to take them over with their own props (`src/components/ChapterSlot.tsx`). When the last slot unmounts, the
mesh stays with `inactive: true`. The mesh gets `transitionState` from whichever page uses it, and it can skip states
(`exiting` straight to `entering`), so `ChapterImage` acts on the change from leaving to entering, not on one state.

**Page transitions.** `@14islands/react-page-transitions` runs the DOM side (`out-in`). The canvas side is in
`TransitionController`: by default twelve columns of a `CurtainEffect` rise over the old page in the next page's colour.
A link with `data={{ hero: path }}` skips the curtain: the old page fades, and that chapter's mesh flies from its slot
to the hero slot of the new page. Lenis is stopped during the exit and the scroll position is restored on back and
forward.

**Loading.** The chapter images are critical in a `PreloadAssets` manifest that lists byte sizes, so progress is exact
from the first frame. The Loading gallery is `deferred="manual"` until `loadDeferred()`. The loader calls
`compileScene()` once assets are ready, and the first page suspends on a promise (`use(introDone)`) until the loader
has gone.

## Workarounds

- **R3F 9 portal size.** `ViewportScrollScene` creates its portal while the element bounds are still 0×0, and R3F 9.8
  only injects a portal's `size` when the parent store changes. Viewports mounted after the canvas keep a 0×0 size:
  the camera fit fails and the scene is blank or huge. `SyncPortalSize` in `src/webgl/viewports/ViewportFrame.tsx`
  writes the element size into the portal store.
- **`scrollTo` options.** The store types `scrollTo(target)` with one argument; at runtime it forwards Lenis options.
  `src/pages/Motion.tsx` casts it.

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
