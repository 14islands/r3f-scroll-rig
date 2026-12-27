# @14islands/r3f-scroll-rig

React library that syncs `@react-three/fiber` meshes with DOM elements and smooth scroll (Lenis). Published to npm.
Public API docs: `docs/api.md`. Changelog: `changelog.md` (add an entry under "Unreleased" for every user-facing change).

## Layout

- `src/` main entry (`src/index.ts`): `GlobalCanvas`, `ScrollScene`, `ViewportScrollScene`, `UseCanvas`, hooks, render API
  - `src/store.ts` zustand v5 store (`useCanvasStore`). `src/config.ts` per-frame state kept outside the store
  - `src/components/GlobalRenderer.tsx` the single global render pass. `ScrollbarFrameloop.ts` keeps Lenis running in `frameloop="demand"`
  - `src/scrollbar/` `SmoothScrollbar` (Lenis), also its own entry `@14islands/r3f-scroll-rig/scrollbar` with no three.js/R3F imports
  - `src/preloader/` `PreloadAssets`, `usePreloader`, `useAsset`, `assetsReady`, `loadDeferred`, `compileScene`, `recordAssets`
- `powerups/` separate entry (`@14islands/r3f-scroll-rig/powerups`), depends on drei
- `dist/` build output, **tracked in git**. Only release commits change it (see Releases)
- `test/e2e/` Playwright browser suite, see `test/e2e/README.md`
- `showcase/` demo site of every feature, and the reference for how to combine them. Architecture notes in its README
- `showcase-webgpu/` one-page demo on three's `WebGPURenderer`: compute shaders, no GLSL. See its README
- `skills/r3f-scroll-rig/` agent skill for building sites with the rig. Ships in the npm package together with `docs/`.
  `.claude/skills/` links to it, so it's also available here: use it when you work on the showcase

## Commands

```sh
yarn test:e2e                        # full browser suite (~2 min, Chromium + SwiftShader, no GPU needed)
yarn test:e2e preloader              # specs matching a file name; -g "title" for test titles
yarn test:e2e:dist                   # same specs against the built dist/
npx tsc --noEmit -p .                # type-check the library
npx tsc -p test/e2e                  # type-check the tests
yarn test:package                    # type-check every entry from the packed tarball (bundler, node10)
```

The build (microbundle 0.15) emits types with the repo's TypeScript and `skipLibCheck`: type-check separately. TypeScript 5.5+
drops `/// <reference>` lines from the `.d.ts` files unless they have `preserve="true"`, and the global `vec3` turns into
`any` in every app. `yarn test:package` catches that. It checks the `dist/` on disk, so build first (CI does).

Building (`yarn build-default`, `build-scrollbar`, `build-powerups`) rewrites tracked files in `dist/`. Outside a release,
revert afterwards: `git checkout -- dist && git clean -fdq dist`. `yarn build` starts two builds in the background and can
exit before `dist/` is complete: run the three scripts one after another.

## Code style

Prettier: no semicolons, single quotes, `printWidth` 120, `trailingComma` es5 (`.prettierrc`). Don't reformat unrelated
lines: `docs/api.md` and `changelog.md` are not prettier-clean, edit them by hand.

## Branches and releases

- `master`: current major (8.x, npm `latest`). Patch releases for 8.x branch from `master` or its tags.
- `develop`: next major (9.0 prereleases, npm `next`). New work goes here through PRs.
- CI (`.github/workflows/e2e.yml`) runs the suite on every PR and on pushes to `master` and `develop`.

Prerelease from `develop`. Bump the version before the build: the bundle contains it (`window.__r3f_scroll_rig`, `debug`).
Built the other way around, next.3 went out calling itself next.2.

```sh
git pull && git status   # clean
npm version prerelease --preid next --no-git-tag-version
yarn build-default && yarn build-scrollbar && yarn build-powerups
grep -rohE '9\.0\.0-next\.[0-9]+' dist | sort -u   # only the new version
git add dist package.json && git commit -m "<version>" && git tag -a v<version> -m "<version>"
npm publish --tag next   # never without --tag on a prerelease: it would become `latest`
git push origin develop --follow-tags
```

Don't bump the version or publish unless asked.

## Docs and the skill

Agents build sites from `docs/api.md` and the skill, and copy what's in there word for word.

- A change in the public API or a newly found pitfall goes into both, in the same PR. Pitfalls are written from the symptom:
  what you see, why, and what to do (`skills/r3f-scroll-rig/references/pitfalls.md`).
- Examples in the skill are `.tsx` files that `test/e2e/specs/skill.spec.ts` runs. Add a new one to that test page.
- Code in the README has to be complete and valid.

## Testing

- Every behavior change gets a browser test. A new test should fail without the change: check it by reverting the fix once.
- Fixture pages live in `test/e2e/fixtures/scenarios/*.tsx`, registered in `scenarios/index.ts`, configured by URL params
  and `__rig.set({...})` controls. The harness (`fixtures/harness.tsx`) records frames, draw calls and GL vs DOM alignment
  from the drawing buffer.
- Network outside localhost fails a test, and so do page errors and `console.error`. Serve test assets from
  `test/e2e/server.mjs`: it generates PNG/KTX2/glTF/blob files, serves the basis transcoder under `/basis/`, and takes
  `?delay=ms` and `?kbps=N` on any asset.
- The repo's devDependencies are the latest stable stack. `test/e2e/stacks/min` pins the oldest versions the peer ranges
  allow: `npm ci --prefix test/e2e/stacks/min`, then `E2E_PORT=4174 E2E_OVERRIDES=test/e2e/stacks/min yarn test:e2e`.
  Changes must pass on both, as in CI. Keep the peer ranges in `package.json` and the min stack in step.
- Lag, jumps and blinks during scrolling don't show in the drawing buffer or in a screenshot at rest. The compositor
  scrolls touch pages by itself, so look at what the browser puts on screen: a screencast during a swipe
  (`touch.spec.ts`), or `node skills/r3f-scroll-rig/scripts/check-scroll.mjs <url>` for a whole page of the showcase.
- WebGPU runs on SwiftShader too, with the flags in `test/e2e/specs/webgpu.spec.ts`. Those pages are checked with
  screenshots: the harness reads the WebGL drawing buffer. The oldest three has no `three/webgpu`, so the spec skips there.
- WebGL runs on SwiftShader (CPU): frames can take hundreds of ms with heavy scenes. Prefer counts (uploads, draw calls,
  shader links, requests) over timings, and measure flaky-looking results over several runs before concluding.

## Things that are easy to get wrong

- `frameloop="demand"`: anything that changes what's on screen must request a frame (`invalidate()`, `requestRender()`).
  Since R3F 8.17, `invalidate()` from a global effect only requests the current frame: request the next one from `useFrame`.
- Lenis is stepped from the R3F loop (`src/scrollbar/SmoothScrollbar.tsx`). A gap over 100ms counts as idle only if Lenis
  was at rest after the previous frame; otherwise slow devices scroll at a fraction of the speed.
- R3F's loader cache is keyed `[LoaderClass, ...urls]`. drei uses three-stdlib's `KTX2Loader`/`GLTFLoader`, which are not
  three's classes. `useTexture([a, b])` and `useTexture(a)` are different entries.
- `PreloadAssets` loads through R3F's `useLoader` function (not a hook inside) so preloaded assets are what the hooks read.
  It starts requests during render and registers them in a microtask, because R3F's `<Canvas>` wraps children in Suspense.
- Hidden objects are skipped by three's `compile()`: use `compileScene()`. `preloadScene()` renders the whole scene with
  culling off: never call it repeatedly (for example from a `<Text onSync>`).
- Keep the rig's bundle free of three-stdlib/drei imports in `src/`: apps pass loader classes in.
- A mesh outside of `ScrollScene`/`ViewportScrollScene` has to call `requestRender()` in its `useFrame`, or the global pass
  skips it with `frameloop="demand"`.
- Touch scrolls on the browser's own thread, and JavaScript is always a frame late. Which canvas is right depends on what the
  mesh should do:
  - Follows an element: the canvas has to travel with the page (`scrollWithPage="touch"`). On a fixed canvas it lags.
  - Backgrounds and page transitions only: the fixed canvas. It's the default and sites depend on it, also with
    `SmoothScrollbar enabled={false}`. Never turn `scrollWithPage` on by default.
  - Stands still on screen: the browser has to hold it. Drawn into a canvas that travels, it jumps back and forth in every
    frame. For a scene in a `position: sticky` section that's `useStickyScene()` or `StickyScrollScene`, for a page
    transition `holdCanvas()`. For a picture behind moving openings it's an `<img>` with `position: sticky`, with holes in the canvas if the canvas covers it (`showcase/src/pages/tracking/Windows.tsx`).
  - Code that computes "stand still" from the scroll position looks right on a desktop, where Lenis scrolls. Always check
    such a section with a touch swipe.
- `holdCanvas()` needs its range when the section is measured, before the page gets there. `useStickyScene()` does that. Code
  that measures sticky elements belongs in `src/utils/measureSticky.ts`. Don't toggle `scrollWithPage` or
  the canvas' `position` during a scroll: the browser rebuilds the layer, and the page shows without it for some frames
  (the white blink). The page behind the canvas has the canvas' background color, so a late frame doesn't flash.
- `position: sticky` needs `overflow: clip` around it, `hidden` turns it off. A clipped box that sticks out of the screen
  still makes the page wider on phones: clip its parent with `overflow-x: clip`.
- `hasSmoothScrollbar` stays true when WebGL fails. Whether there's a canvas is `isCanvasAvailable`, which is also false
  while the WebGL context is lost (`src/components/ContextLoss.tsx`). The R3F loop goes on then, and Lenis with it.
- `SmoothScrollbar` has one Lenis for as long as it's mounted (a new one when `enabled` changes). The canvas mounting or
  unmounting only changes which loop steps it. Don't give it another `key` or component for that: its children, often a
  whole page, would mount again. With several scrollbars, `src/scrollbar/globalScrollbar.ts` decides which one is global.
- drei is only used for `<Text>` in `powerups/`. The minimum is 9.78 because drei 9.95+ imports `BatchedMesh`, which three
  has from 0.159: with a newer minimum the three range would be wrong.
- Scenes outlive their DOM elements by a frame or two when a page unmounts: check refs in `useFrame`.
