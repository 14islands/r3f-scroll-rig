/// <reference path="../types/global.d.ts" preserve="true" />
import { MutableRefObject } from 'react';
import type { ScrollData } from '../scrollbar/SmoothScrollbarTypes';
import type { Rect, Bounds, TrackerOptions, Tracker } from './useTrackerTypes';
export declare function updateBounds(bounds: Bounds, rect: Rect, scroll: ScrollData, size: any): void;
export declare function updatePosition(position: vec3, bounds: Bounds, scaleMultiplier: number): void;
/** For a scene that follows somebody else's tracker */
export declare const NO_ELEMENT: MutableRefObject<HTMLElement>;
/**
 * Returns the current Scene position of the DOM element
 * based on initial getBoundingClientRect and scroll delta from start
 */
declare function useTracker(track: MutableRefObject<HTMLElement>, options?: TrackerOptions): Tracker;
export { useTracker };
