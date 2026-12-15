export declare type AssetType = 'texture' | 'ktx2' | 'gltf' | 'file';
export declare type AssetGroup = 'critical' | 'deferred';
export declare type AssetStatus = 'queued' | 'loading' | 'loaded' | 'error';
export declare type AssetState = {
    url: string | string[];
    type: AssetType;
    group: AssetGroup;
    status: AssetStatus;
    bytesLoaded: number;
    bytesTotal?: number;
    data?: any;
    error?: string;
};
export declare type AssetError = {
    url: string | string[];
    message: string;
};
export declare type PreloaderState = {
    /** true once every critical asset has loaded (or failed) and its textures are on the GPU. Never goes back to false. */
    ready: boolean;
    /** 0..1 over the critical assets, weighted by bytes. Never decreases. Exactly 1 when `ready` turns true. */
    progress: number;
    /** settled (loaded or failed) critical assets */
    loaded: number;
    /** registered critical assets */
    total: number;
    errors: AssetError[];
    /** deferred assets: settled and registered */
    deferred: {
        loaded: number;
        total: number;
    };
    assets: Record<string, AssetState>;
};
export declare const usePreloader: import("zustand").UseBoundStore<PreloaderState, import("zustand").StoreApi<PreloaderState>>;
/** Store key of a manifest entry: the URL, or the URLs of an array entry joined in order */
export declare const assetKey: (url: string | string[]) => string;
/** Recompute the derived fields after `assets` changed. `ready` is set separately, after GPU warm-up. */
export declare function updateAssets(change: (assets: Record<string, AssetState>) => void): void;
export declare const criticalPending: () => boolean;
export declare function markReady(): void;
/** Resolves when the critical assets are ready (see `usePreloader().ready`). */
export declare const assetsReady: () => Promise<void>;
