import React, { MutableRefObject, ReactNode } from 'react';
import { Scene } from 'three';
import type { ScrollState, Tracker } from '../hooks/useTrackerTypes';
export interface ScrollSceneChildProps {
    track: MutableRefObject<HTMLElement>;
    margin: number;
    priority: number;
    scale: vec3;
    scrollState: ScrollState;
    inViewport: boolean;
    scene: Scene;
}
interface IScrollScene {
    track: MutableRefObject<HTMLElement>;
    /** follow this instead of `track`, for instance the result of useStickyScene() */
    tracker?: Tracker;
    children: (state: ScrollSceneChildProps) => ReactNode;
    margin?: number;
    inViewportMargin?: string;
    inViewportThreshold?: number;
    visible?: boolean;
    hideOffscreen?: boolean;
    scissor?: boolean;
    debug?: boolean;
    as?: string;
    priority?: number;
    scene?: Scene;
    [key: string]: any;
}
/**
 * Generic THREE.js Scene that tracks the dimensions and position of a DOM element while scrolling
 * Scene is positioned and scaled exactly above DOM element
 *
 * @author david@14islands.com
 */
declare function ScrollScene({ track, tracker, children, margin, // Margin outside scissor to avoid clipping vertex displacement (px)
inViewportMargin, inViewportThreshold, visible, hideOffscreen, scissor, debug, as, priority, scene, ...props }: IScrollScene): React.JSX.Element;
export { ScrollScene };
