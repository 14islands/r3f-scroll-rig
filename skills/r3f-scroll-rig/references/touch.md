# Touch scrolling

## Why phones are different

With a wheel, Lenis scrolls the page from JavaScript, in the frame that draws the canvas. Page and meshes move together.

Touch, keyboard and dragging the scrollbar are left to the browser, which scrolls on a thread of its own. The page is already somewhere else when JavaScript hears of it. A canvas that's fixed to the window shows the meshes where the elements were a frame or more ago, so they trail behind the page.

`scrollWithPage` puts the canvas into the page. After each frame the rig places it at the scroll position the frame was drawn for. What the browser scrolls before the next frame moves both. The meshes stay on their elements even when frames are late.

| | Canvas fixed to the window | Canvas that scrolls with the page |
| --- | --- | --- |
| Meshes on elements that scroll | lag | in place |
| Meshes that stand still on screen | in place | jump in every frame, unless the browser holds them |

`scrollWithPage="touch"` turns it on for touch devices, decides once, and works with server rendering. It adds `overscan={0.25}`: a quarter of a screen extra above and below, for flicks that outrun a frame. That's 50% more pixels, so cap `dpr` at 1.5 on phones.

## Fixed or with the page

| On phones the canvas draws | Pick |
| --- | --- |
| Backgrounds, transitions, a cursor or an intro: things that stand still on screen | fixed, the default |
| Images, text or models in the place of elements | `scrollWithPage="touch"` |
| Both | `scrollWithPage="touch"`, and make the background with CSS. A gradient is fine in WebGL, grain or stars shake |

A site that shows HTML images on phones and keeps WebGL for the background and the page transitions wants the fixed canvas. Don't turn on `scrollWithPage` there: it makes the background jump.

Smooth scroll is a separate choice. `<SmoothScrollbar enabled={!isTouch} />` gives phones native scroll with either canvas. Keep the component mounted, or tracked meshes don't follow the page at all. `hasSmoothScrollbar` is `false` then, elements with `styles.hiddenWhenSmooth` show, and `useWebGL()` from `SiteCanvas.tsx` returns `false`. Check `isCanvasAvailable` alone for what should run there.

## Standing still

Nothing that runs in JavaScript can hold something still during a touch scroll. It always answers a frame late. The browser can, and there are three ways to ask it.

**A pinned section with a scene.** CSS pins the element. `useStickyScene(ref)` measures where it sticks and lets go, keeps the scene on it, and has the browser hold the canvas between the same two scroll positions. `examples/PinnedScene.tsx` shows it with the global camera and with a camera of its own. `StickyScrollScene` from the powerups is the short form for one mesh.

- `scrollState.pinned` is 0 until the element sticks and 1 from when it lets go. `scrollState.progress` belongs to the parent and starts when that enters the screen: don't drive a pinned animation with it.
- The hook takes any element inside the sticky one too. For several meshes in one section, call it once for each.
- To hold the canvas for a scene you place yourself, call it and ignore the result.
- Call `reflow()` from `useScrollRig()` when the section changes height and the page doesn't.
- One range is held at a time. Things that stick next to each other have to do it between the same scroll positions, so put them in one sticky element.
- While the canvas is held, meshes on elements that scroll lag again. Don't let scrolling meshes share the screen with a pinned scene for long.
- Don't call `holdCanvas()` for the same section yourself. Pass `hold={false}` (`{ hold: false }` for the hook) if you have to.

**A picture behind moving openings.** Leave it out of the canvas. Each opening gets an `<img>` with `position: sticky`, clipped by the opening: `examples/Openings.tsx`. It's part of the page, in front of the canvas.

If WebGL has to draw around or over the opening, the picture goes behind the canvas. Then it can't be inside the page wrapper, whose `z-index` lifts everything in it above the canvas: portal it to a sibling of the wrapper that covers the same area, with `z-index: -1`. A canvas with a background needs a hole there, a plane that writes alpha 0 (`blending: NoBlending`), and post-processing has to keep the alpha. The showcase in the repository does this (`showcase/src/pages/tracking/Windows.tsx`).

**Anything else.** `holdCanvas('transition', true)` holds the canvas everywhere until you call it with `false`: for a page transition or an overlay. `holdCanvas(owner, { start, end })` does it between two scroll positions. Set those before the page gets there. In the middle of a scroll it's too late, and the canvas blinks or jumps.

## Rules

- Don't change `scrollWithPage` during a scroll or for a section. The browser drops the canvas layer and builds a new one, and the page shows without it for a few frames.
- `<body>` has the background color of the canvas, so a late frame isn't visible as a flash.
- The page wrapper covers the whole page. The rig sets `position: relative` on a static `<body>`. Another positioned element between the canvas and the body has to be as tall as the page.
- Nothing may be wider than the screen. A phone lets people drag such a page sideways, and it breaks fixed elements. `overflow: hidden` on a wrapper hides it but turns off `position: sticky` inside: use `overflow-x: clip`.
- `position: sticky` stops working inside any parent with `overflow` other than `visible` or `clip`.
- `100vh` is the large screen on phones, behind the URL bar. The canvas uses it so it doesn't resize while the bar moves. Use `100svh` for content that has to be visible.
- Holding needs `overflow: clip`, Safari 16 and later. In older versions a held scene can shake.
- OrbitControls and drag libraries set `touch-action: none`, and people get stuck on the element. Set `touch-action: pan-y !important`.
