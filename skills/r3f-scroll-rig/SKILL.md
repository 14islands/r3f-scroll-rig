---
name: r3f-scroll-rig
description: Build and debug websites where three.js / React Three Fiber meshes follow DOM elements and scroll, with @14islands/r3f-scroll-rig (GlobalCanvas, ScrollScene, ViewportScrollScene, UseCanvas, SmoothScrollbar, useTracker). Use it whenever a project has this package or the user asks for WebGL images, shader effects on page content, 3D models placed in a layout, pinned 3D sections, smooth scroll with WebGL, or one canvas behind a whole React site, even if they don't name the library. Also use it when such a page lags, jumps, blinks white, stays blank or freezes while scrolling, above all on phones.
---

# Building sites with r3f-scroll-rig

The page is normal HTML and CSS. One canvas lies behind all of it, and draws meshes in the place of elements it tracks. The DOM owns layout, text, links and loading. WebGL replaces how some elements look, and the page has to work without it.

Two consequences decide most of the code:

- Components live in two React trees. What's inside `<UseCanvas>` is moved to the canvas and rendered there. It doesn't see your component's new state or your React contexts.
- Two things scroll: the page and the canvas. When they disagree for a frame, you see lag, jumps or blinks. Type checks, unit tests and screenshots at rest don't show it. Run the check at the end of this file.

This text matches the version it ships with. `scrollWithPage`, `useStickyScene` and `holdCanvas` came after `9.0.0-next.2`: if `grep useStickyScene node_modules/@14islands/r3f-scroll-rig/dist/src/index.d.ts` finds nothing, the touch parts don't apply and meshes trail behind the page on phones. Tell the user.

## Order of work

1. Build the page in HTML and CSS until it's finished without WebGL. Every element that gets a mesh needs a size from CSS (`aspect-ratio`, `height`), because the mesh copies it.
2. Add the canvas once, above the routes: `examples/SiteCanvas.tsx`.
3. Replace elements one at a time, starting from the examples below. Render the WebGL part when `useWebGL()` from `SiteCanvas.tsx` is true. `hasSmoothScrollbar` alone stays true when WebGL fails.
4. Run the check after each kind of scene you add, on the phone setting first. It's the harder one.

## Setup

```sh
npm i @14islands/r3f-scroll-rig @react-three/fiber three
```

Copy `examples/SiteCanvas.tsx`. It imports the CSS, picks touch settings and respects reduced motion. Then put the page above the canvas:

```tsx
'use client'
export function Shell({ children }: { children: React.ReactNode }) {
  const page = useRef<HTMLDivElement>(null!)
  return (
    <>
      <SiteCanvas page={page} />
      <div ref={page} style={{ position: 'relative', zIndex: 1 }}>
        {children}
      </div>
    </>
  )
}
```

- Vite: render `Shell` in `App`, with the router inside.
- Next.js App Router: render `Shell` in `app/layout.tsx`. Every file that imports the rig starts with `'use client'`.
- Next.js Pages Router: render `Shell` in `_app`.

Pick the canvas for phones once, by what it draws there:

- Meshes in the place of elements: `scrollWithPage="touch"`, as in the example.
- Only backgrounds, transitions and other things that stand still on screen: leave it out. The canvas is fixed to the window then, and there's nothing to sync. This is also the choice if the user wants native scroll and no mesh on elements on phones.

`SmoothScrollbar` stays mounted in both. To turn smooth scroll off, pass `enabled={false}`: the trackers get the scroll position from it.

Backgrounds: the canvas is behind the page, so an opaque background on a section covers its meshes. Put the page color on `<body>`, leave the wrapper and any section with a mesh transparent.

## Which component

| You want | Use | Start from |
| --- | --- | --- |
| An image, a plane or a shader in the place of an element | `ScrollScene` | `examples/WebGLImage.tsx` |
| A 3D object with its own camera, lights or controls | `ViewportScrollScene` | `examples/ModelViewer.tsx` |
| A section that stays on screen while the page scrolls | `position: sticky` and `useStickyScene` | `examples/PinnedScene.tsx` |
| A photo that stands still behind moving openings | CSS, no WebGL | `examples/Openings.tsx` |
| DOM that reacts to its scroll position, without WebGL | `useTracker` | `docs/api.md` |
| A background behind every page | a child of `GlobalCanvas` | `docs/api.md`, "Children as render function" |
| A loading screen with progress | `PreloadAssets`, `usePreloader` | `docs/api.md` |

The API reference is in the package: `node_modules/@14islands/r3f-scroll-rig/docs/api.md`. Search it for the component, it's long.

## What goes wrong

**State doesn't reach the canvas.** Children of `<UseCanvas>` are rendered once, with what they closed over. Pass everything that changes as a prop on `<UseCanvas>` too. It hands its props on to its child:

```tsx
<UseCanvas color={color}>
  <Scene track={el} color={color} />
</UseCanvas>
```

Create the tracked `ref` in the DOM component and pass it down. Define scene components at module level, or hot reload stops working.

**Nothing moves until you scroll.** With `frameloop="demand"` a frame is drawn when somebody asks. Scrolling, new props and resizes ask for you. Your own animations, tweens, pointer handlers and uniform writes have to call `invalidate()`, and a running animation calls it in every `useFrame`. After a pause `delta` is as long as the pause, so clamp it.

**A mesh is there but isn't drawn.** Outside of `ScrollScene` nothing tells the rig that the global scene changed. Call `requestRender()` from `useScrollRig()` in the `useFrame` that moves it.

**Sizes are off by 100.** World units are pixels times `scaleMultiplier`. Take sizes from the `scale` the scene gets, never from constants. `useThree().size` includes the overscan, so use `useWindowSize()` for the size of the screen.

**A 3D object leans when it isn't in the middle of the screen.** The global camera sees 50 degrees. `camera={{ fov: 20 }}` on `GlobalCanvas` moves it back and flattens the view. The size of elements doesn't change.

**One loading texture hides everything.** Give every scene that loads something its own `<Suspense>` inside `ScrollScene`.

**Meshes lag, jump or blink on a phone.** The browser scrolls touch pages without waiting for JavaScript. With `scrollWithPage` the canvas is part of the page and travels with it. Whatever should stand still on screen now needs the opposite, and the browser has to do it, because any script comes a frame late:

- A pinned scene: `StickyScrollScene` or `useStickyScene()`. They hold the canvas while the element sticks. `scrollState.pinned` goes from 0 to 1 in that time.
- A page transition: `holdCanvas('transition', true)`, and `false` when it's over.
- A still picture behind moving openings: an `<img>` with `position: sticky`, see `examples/Openings.tsx`. Drawn into the canvas, it jumps in every frame.
- Never switch `scrollWithPage` while the page scrolls. The browser rebuilds the layer and the canvas blinks.
- `<body>` gets the canvas' background color. A fast flick can outrun the canvas, and that's what shows.

Read `references/touch.md` before you build anything pinned or fixed that involves the canvas. Read `references/pitfalls.md` when something looks wrong: it goes from symptom to cause.

## Check it

You can't see jank in code, and a page can be right at every position it stops at. This script scrolls like a finger, records what the browser shows, and compares each screen with the same position at rest:

```sh
node <this skill>/scripts/check-scroll.mjs http://localhost:3000/            # phone
node <this skill>/scripts/check-scroll.mjs http://localhost:3000/ --desktop  # wheel
```

It takes about a minute, and needs Playwright. Use `--from` and `--to` for one section of a long page. It reports meshes that aren't on their place, things that should stand still but move, blinks, a page wider than the screen, and console errors. It saves the worst screens as images, moving next to resting. Look at them before you change code: something you animate on purpose while the page scrolls can be reported too.

Parts that your code animates with the scroll position are left out, because they're late by design. To check the position of a scene that turns or moves, freeze that animation for one run.

It usually runs WebGL in software, far slower than a phone's GPU. Swipes are slow for that reason, and fast flicks aren't tested. Ask the user to try those on a real phone.

For your own screenshots: some browsers without a GPU refuse to start the canvas, and you'd be looking at the HTML fallback. Check that `<html>` has the class `js-has-global-canvas`. If not, pass `gl={{ failIfMajorPerformanceCaveat: false }}` for the test.

Before you say it's done:

- the check passes on the phone and the desktop setting
- the page is complete without WebGL. Make `HTMLCanvasElement.prototype.getContext` return `null` before the page loads, and look
- the canvas is idle when nothing moves
- going to another route and back leaves no meshes behind
