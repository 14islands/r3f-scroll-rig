interface ICanvasPosition {
    element: () => HTMLElement | null;
    scrollWithPage: boolean;
    overscan: number;
    eventPrefix?: string;
}
/**
 * Moves the canvas with the page (`scrollWithPage` on the GlobalCanvas).
 *
 * Native scrolling (touch, keyboard, dragging the scrollbar) runs in the browser's compositor. The page moves on screen
 * before the main thread hears about it, so meshes on a fixed canvas trail behind their DOM elements. Here the canvas
 * is part of the page: after every frame it sits at the scroll position the frame was drawn for. Until the next frame
 * arrives, the compositor moves canvas and DOM together and the meshes stay on their elements.
 *
 * Sticky elements stop moving in the middle of a scroll, also without waiting for the main thread. So the canvas is
 * sticky too, in a rail that starts and ends where the element does (`holdCanvas`): the compositor stops both at once.
 * Only the rail and the transform ever change. Switching the canvas between `fixed` and `absolute` instead makes the
 * browser rebuild its layer, which shows as a blink.
 */
export declare const CanvasPosition: ({ element, scrollWithPage, overscan, eventPrefix }: ICanvasPosition) => null;
export {};
