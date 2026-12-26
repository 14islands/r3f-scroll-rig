import React, { MutableRefObject, ReactNode } from 'react';
import type { Tracker } from '../hooks/useTrackerTypes';
import type { ScrollState } from '../hooks/useTrackerTypes';
interface IViewportScrollScene {
    track: MutableRefObject<HTMLElement>;
    /** follow this instead of `track`, for instance the result of useStickyScene() */
    tracker?: Tracker;
    children: (state: ViewportScrollSceneChildProps) => ReactNode;
    margin?: number;
    inViewportMargin?: string;
    inViewportThreshold?: number;
    visible?: boolean;
    hideOffscreen?: boolean;
    debug?: boolean;
    orthographic?: boolean;
    priority?: number;
    hud?: boolean;
    camera?: any;
    [key: string]: any;
}
export interface ViewportScrollSceneChildProps {
    track: MutableRefObject<HTMLElement>;
    margin: number;
    priority: number;
    scale: vec3;
    scrollState: ScrollState;
    inViewport: boolean;
}
declare function ViewportScrollScene({ track, tracker, margin, // Margin outside viewport to avoid clipping vertex displacement (px)
inViewportMargin, inViewportThreshold, priority, ...props }: IViewportScrollScene): React.JSX.Element;
export { ViewportScrollScene };
