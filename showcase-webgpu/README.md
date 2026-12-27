# Solid HTML

A WebGPU demo of the scroll rig. All images on the page are made of the same 262,144 grains of sand. When you scroll, a photo runs out of its `<img>`, lands on the headings below it and fills the next one. Gravity turns around when you scroll back up.

The page is normal HTML and CSS. Without WebGPU, or with the Sand switch off, that's what you see.

```sh
yarn                  # in the repo root first, then in this folder
yarn dev
yarn build && yarn preview
yarn typecheck
```

`BASE_PATH=/some/path/ yarn build` builds it for a subfolder.

- `?grains=1048576` for a big GPU, `?grains=65536` for a small one. Phones get 98,304.
- The X-ray switch (or the X key) shows what the sand collides with.
- The first heading is editable.

## What the rig does here

| On the page | Rig |
| --- | --- |
| One `WebGPURenderer` behind the whole page | `<GlobalCanvas gl={createRenderer}>` in `src/canvas/Canvas.tsx` |
| Every photo place is an `<img>` that CSS sizes | `useTracker` in `src/sand/Places.tsx`, `styles.hiddenWhenSmooth` hides the original |
| Text is solid | A `ScrollScene` per element with `scene={solidScene}`: the rig keeps the meshes in place, in a scene that's drawn into the collision texture (`src/sand/Solid.tsx`) |
| Text stays solid in the pinned section | `<ScrollScene tracker={useStickyScene(track)}>` |
| Scrolling turns gravity | `scrollState.pinned` from `useStickyScene` |
| The sliders change `grid-template-columns` and `gap` | `reflow()` from `useScrollRig` |
| Photos stick to the page during a touch scroll | `scrollWithPage="touch"` |
| The GPU is idle when nothing moves | `frameloop="demand"`, and `requestRender()` while the sand does |

`<Sand>` runs in a `useFrame` with priority 10. The rig has moved its scenes by then (1) and draws after it (1000).

## The simulation

`src/sand/simulation.ts`, a 2D material point method (MLS-MPM) in TSL compute shaders. Positions are in CSS pixels from the top left of the window, so they compare directly with the rig's trackers.

- Pressure keeps sand from being compressed. Shear stress grows up to a share of that pressure, the friction limit. That's why it piles up where a fluid would level out.
- 65,536 grains carry mass to a grid of about 35,000 cells, the rest only follow it. More grains cost little.
- Thin sand isn't a continuum: at low density each grain falls on its own and bounces off the letters.
- The letters are signed distance fields. A `Range` around each character says where the browser put it, so kerning and line breaks are right (`src/sand/glyphs.ts`).
- Every photo has a grid of places with a bitmask per column. A grain that lands takes the lowest free place with an atomic OR. There are as many grains as places, so each photo is complete in the end.
- Color, light and shape are computed once per grain in a compute pass. The draw is one mesh with four vertices per grain and no instancing (`src/sand/material.ts`).

## Limits

- It needs WebGPU: the WebGL 2 fallback of `WebGPURenderer` has no atomics in compute shaders.
- The simulation runs at 200 to 480 steps per second of simulated time. Below 40 frames per second it goes into slow motion.

## Credits

Photos from Unsplash, the same as in [`../showcase`](../showcase/README.md). Type: Archivo by Omnibus-Type, SIL Open Font License (`public/fonts/OFL.txt`).
