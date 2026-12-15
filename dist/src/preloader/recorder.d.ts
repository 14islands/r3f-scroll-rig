import type { WebGLRenderer } from 'three';
import { AssetGroup, AssetType } from './store';
export declare type RecordedLoad = {
    url: string;
    type: AssetType;
    /** ms since the page started (performance.now()) */
    startedAt: number;
    /** started after `ready`: a candidate for the deferred group */
    afterReady: boolean;
    /** in a <PreloadAssets> manifest */
    listed: boolean;
    /** bytes, from the Resource Timing API when the browser exposes them (same origin, or Timing-Allow-Origin) */
    size?: number;
};
export declare type AssetReport = {
    /** every URL a three.js loader started, in order. Files inside a glTF and decoder files are left out */
    loads: RecordedLoad[];
    /** loaded, but not in any manifest */
    unlisted: RecordedLoad[];
    /**
     * in a manifest and loaded, but referenced by none of the scenes rendered since recording started, as they are
     * at the time of the report (textures, ktx2, gltf). An asset whose mesh has since gone (a finished intro) shows up too.
     */
    unused: string[];
    /** manifest suggestion: listed and unlisted loads, in load order, with group and size */
    manifest: {
        url: string;
        group: AssetGroup;
        size?: number;
    }[];
};
declare type Options = {
    /** console.warn a summary when unlisted assets load (debounced). Default true */
    warn?: boolean;
};
/**
 * Development helper: records every URL three.js loaders start (through DefaultLoadingManager), and compares them
 * with the <PreloadAssets> manifest. Call it before the app renders, e.g. at the top of your entry file:
 *
 *   if (process.env.NODE_ENV === 'development') recordAssets()
 *
 * Then read `assetReport()` (or `window.__scrollRigAssets()` in the console).
 */
export declare function recordAssets(opts?: Options): void;
/** Called by <PreloadAssets>: remember which scenes are rendered, to find unused assets */
export declare function attachRecorder(gl: WebGLRenderer): void;
export declare function assetReport(): AssetReport;
export {};
