/// <reference path="../types/global.d.ts" preserve="true" />
import type { MutableRefObject } from 'react';
import type { ScrollData } from '../scrollbar/SmoothScrollbarTypes';
export interface ScrollState {
    inViewport: boolean;
    progress: number;
    visibility: number;
    viewport: number;
    /** for `position: sticky` (StickyScrollScene, useStickyScene): 0 when the element sticks, 1 when it lets go */
    pinned?: number;
}
export type Rect = {
    top: number;
    bottom: number;
    left: number;
    right: number;
    width: number;
    height: number;
};
export type Bounds = Rect & {
    x: number;
    y: number;
    positiveYUpBottom: number;
};
export interface Tracker {
    rect: Rect;
    scale: vec3;
    inViewport: boolean;
    bounds: Bounds;
    scrollState: ScrollState;
    position: vec3;
    update: (args?: {
        onlyUpdateInViewport?: boolean;
        scroll?: any;
    }) => void;
}
export interface TrackerOptions {
    rootMargin?: string;
    threshold?: number;
    autoUpdate?: boolean;
    wrapper?: Window | HTMLDivElement;
    [key: string]: any;
}
export interface StickySceneOptions {
    /** hold a `scrollWithPage` canvas still while the element sticks. Default: true */
    hold?: boolean;
    /** track the whole viewport instead of the element */
    fillViewport?: boolean;
    rootMargin?: string;
    threshold?: number;
    wrapper?: TrackerOptions['wrapper'];
}
export interface StickyTracker extends Tracker {
    scrollState: ScrollState & {
        pinned: number;
    };
    /** the parent of the sticky element, which it travels through */
    area: Tracker & {
        track: MutableRefObject<HTMLElement>;
    };
}
export type UpdateCallback = {
    onlyUpdateInViewport?: boolean;
    scroll?: ScrollData;
};
