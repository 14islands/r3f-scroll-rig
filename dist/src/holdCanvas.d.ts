/** Scroll positions between which something `position: sticky` stands still: where it starts to stick and lets go */
export type HoldRange = {
    start: number;
    end: number;
};
/**
 * Holds a `scrollWithPage` canvas still on screen, for scenes that belong to a `position: sticky` element.
 *
 * - a range: between these scroll positions. Set it before the page gets there: the browser then holds and releases the
 *   canvas in the same moment as the sticky element, without waiting for a frame.
 * - `true`: everywhere, for instance during a page transition.
 * - `false`: `owner` doesn't need it anymore.
 *
 * Does nothing without `scrollWithPage`: that canvas always stands still.
 */
export declare function holdCanvas(owner: unknown, range: HoldRange | boolean): void;
/** The range the page is in, or the one closest to it */
export declare function closestHold(scroll: number): HoldRange;
export declare function onHoldChange(listener: () => void): () => void;
