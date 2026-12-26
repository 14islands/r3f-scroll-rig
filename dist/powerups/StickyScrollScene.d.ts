import React from 'react';
/**
 * A ScrollScene for a `position: sticky` element. The mesh stops where the element does, `scrollState.pinned` goes from
 * 0 when it sticks to 1 when it lets go, and a canvas with `scrollWithPage` is held still in between.
 */
export declare const StickyScrollScene: ({ children, track, stickyLerp, fillViewport, hold, inViewportMargin, inViewportThreshold, ...props }: any) => React.JSX.Element;
