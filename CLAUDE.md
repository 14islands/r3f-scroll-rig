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

## Commands

```sh
yarn test:e2e                        # full browser suite (~2 min, Chromium + SwiftShader, no GPU needed)
yarn test:e2e preloader              # specs matching a file name; -g "title" for test titles
yarn test:e2e:dist                   # same specs against the built dist/
npx tsc --noEmit -p .                # type-check the library
npx tsc -p test/e2e                  # type-check the tests
```

The build (microbundle 0.15) uses its own TypeScript 4.9 with `skipLibCheck`: type-check with the repo's TypeScript 5.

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

Prerelease from `develop` (needs a clean working tree, or `npm version` refuses and `npm publish` retries the old version):

```sh
git pull && git status   # clean
yarn build-default && yarn build-scrollbar && yarn build-powerups
git add dist && git commit -m "Build <version>"
npm version prerelease --preid next
npm publish --tag next   # never without --tag on a prerelease: it would become `latest`
git push origin develop --follow-tags
```

Don't bump the version or publish unless asked.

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
