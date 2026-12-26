import { MutableRefObject } from 'react';
import type { StickySceneOptions, StickyTracker } from './useTrackerTypes';
/**
 * `useTracker` for an element that is `position: sticky`, or inside of one. `position` and `bounds` stop where the
 * browser stops the element, `scrollState.pinned` goes from 0 when it sticks to 1 when it lets go, and a canvas with
 * `scrollWithPage` is held still in between.
 *
 * Pass the result as `tracker` to a ScrollScene or ViewportScrollScene, read it in your own useFrame, or ignore it if
 * all you want is to hold the canvas.
 */
export declare function useStickyScene(track: MutableRefObject<HTMLElement>, { hold, fillViewport, rootMargin, threshold, wrapper }?: StickySceneOptions): StickyTracker;
