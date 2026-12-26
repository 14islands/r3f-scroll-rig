# Touch scrolling

## Why phones are different

With a wheel, Lenis scrolls the page from JavaScript, in the frame that draws the canvas. Page and meshes move together.

Touch, keyboard and dragging the scrollbar are left to the browser, which scrolls on a thread of its own. The page is already somewhere else when JavaScript hears of it. A canvas that's fixed to the window shows the meshes where the elements were a frame or more ago, so they trail behind the page.

`scrollWithPage` puts the canvas into the page. After each frame the rig places it at the scroll position the frame was drawn for. What the browser scrolls before the next frame moves both. The meshes stay on their elements even when frames are late.

| | Canvas fixed to the window | Canvas that scrolls with the page |
| --- | --- | --- |
| Meshes on elements that scroll | lag | in place |
| Meshes that stand still on screen | in place | jump in every frame, unless the browser holds them |

Set it once per device, before the canvas mounts (`examples/SiteCanvas.tsx`). `overscan={0.25}` draws a quarter of a screen extra above and below, for flicks that outrun a frame. That's 50% more pixels: cap `dpr` at 1.5 on phones.

## Standing still

Nothing that runs in JavaScript can hold something still during a touch scroll. It always answers a frame late. The browser can, and there are three ways to ask it.

**A pinned section with a scene.** CSS pins the element. `holdCanvas(owner, { start, end })` makes the browser hold the canvas between the same two scroll positions. See `examples/PinnedScene.tsx`.

- Set the range in a layout effect when the section is measured. If you call it once the section sticks, it's too late and the canvas blinks or jumps.
- `start` is where the element begins to stick, `end` where it lets go. Being off by the height of a header gives a jump of that height.
- Measure again when the content above changes height (`reflowCompleted` from `useScrollRig()`).
- Release it on unmount with `holdCanvas(owner, false)`.
- While the canvas is held, meshes on elements that scroll lag again. Don't let scrolling meshes share the screen with a pinned scene for long.

**A picture behind moving openings.** Leave it out of the canvas. Each opening gets an `<img>` with `position: sticky`, clipped by the opening: `examples/Openings.tsx`. It's part of the page, in front of the canvas.

If WebGL has to draw around or over the opening, the picture goes behind the canvas. Then it can't be inside the page wrapper, whose `z-index` lifts everything in it above the canvas: portal it to a sibling of the wrapper that covers the same area, with `z-index: -1`. A canvas with a background needs a hole there, a plane that writes alpha 0 (`blending: NoBlending`), and post-processing has to keep the alpha. The showcase in the repository does this (`showcase/src/pages/tracking/Windows.tsx`).

**A page transition or an overlay.** `holdCanvas('transition', true)` holds the canvas everywhere until you call it with `false`.

## Rules

- Don't change `scrollWithPage` during a scroll or for a section. The browser drops the canvas layer and builds a new one, and the page shows without it for a few frames.
- `<body>` has the background color of the canvas, so a late frame isn't visible as a flash.
- The page wrapper covers the whole page. The rig sets `position: relative` on a static `<body>`. Another positioned element between the canvas and the body has to be as tall as the page.
- Nothing may be wider than the screen. A phone lets people drag such a page sideways, and it breaks fixed elements. `overflow: hidden` on a wrapper hides it but turns off `position: sticky` inside: use `overflow-x: clip`.
- `position: sticky` stops working inside any parent with `overflow` other than `visible` or `clip`.
- `100vh` is the large screen on phones, behind the URL bar. The canvas uses it so it doesn't resize while the bar moves. Use `100svh` for content that has to be visible.
- Holding needs `overflow: clip`, Safari 16 and later. In older versions a held scene can shake.
- OrbitControls and drag libraries set `touch-action: none`, and people get stuck on the element. Set `touch-action: pan-y !important`.
