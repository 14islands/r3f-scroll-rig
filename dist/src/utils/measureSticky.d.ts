import type { Rect } from '../hooks/useTrackerTypes';
export type StickyMeasure = {
    /** where the tracked element is on the page while nothing sticks yet, in px */
    rect: Rect;
    /** the scroll positions where the sticky element starts to stick and where it lets go. The same if it never sticks */
    start: number;
    end: number;
};
/** The element that sticks to the top of the window: `el` itself, or the closest one around it */
export declare function findSticky(el: HTMLElement): HTMLElement | null;
/**
 * Where `el` is on the page, and between which scroll positions `sticky` (`el` or a parent of it) holds it still.
 * Works at any scroll position, also while it sticks.
 */
export declare function measureSticky(el: HTMLElement, sticky: HTMLElement | null, { x: scrollX, y: scrollY }: {
    x: number;
    y: number;
}): StickyMeasure;
