import type Lenis from 'lenis';
import type { ScrollCallback } from 'lenis';
import { ScrollToConfig, ScrollToTarget } from './SmoothScrollbarTypes';
export interface GlobalScrollbar {
    /** Set once, when it first mounts */
    order?: number;
    enabled: boolean;
    /** Undefined while its Lenis is being replaced */
    control?: {
        __lenis: Lenis;
        scrollTo: (target: ScrollToTarget, options?: ScrollToConfig) => void;
        onScroll: (cb: ScrollCallback) => () => void;
    };
    /** Write its scroll position to the global scroll state */
    shareScroll?: () => void;
}
export declare function addGlobalScrollbar(scrollbar: GlobalScrollbar): () => void;
/** Put `scrollTo`, `onScroll` and Lenis of the current scrollbar in the store */
export declare function shareControl(): void;
/** Put `enabled` of the current scrollbar in the store and on `<html>` */
export declare function shareEnabled(): void;
