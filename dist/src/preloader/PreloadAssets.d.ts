import type { WebGLRenderer, Loader } from 'three';
import { AssetType, AssetGroup } from './store';
import { inferType } from './inferType';
declare type LoaderClass = new (...args: any[]) => Loader | {
    load: (...args: any[]) => any;
};
declare type Extensions = (loader: any) => void;
export declare type AssetEntry = {
    /**
     * One URL, or several loaded as one entry for hooks that take an array: `useTexture([a, b])` is cached under
     * `[TextureLoader, a, b]`, so it only reuses an entry with the same URLs in the same order
     */
    url: string | string[];
    /** inferred from the extension: .ktx2, .glb/.gltf, images are textures, anything else is a file */
    type?: AssetType;
    /** critical assets gate `ready`. Deferred ones start loading after that. Default: critical */
    group?: AssetGroup;
    /** size in bytes. Makes progress exact from the start, and is the only size source for images */
    size?: number;
    /** loader class for this asset. Must be the class the reading hook uses, or the asset is loaded twice */
    loader?: LoaderClass;
    /** runs on the loader before the request, like useLoader's third argument */
    extensions?: Extensions;
    /**
     * called with the loaded asset and the renderer before the GPU upload, for instance to set colorSpace, flipY or
     * `anisotropy = gl.capabilities.getMaxAnisotropy()`. Changing those after the upload (and setting needsUpdate)
     * uploads the texture a second time.
     */
    configure?: (asset: any, gl: WebGLRenderer) => void;
};
export declare type PreloadAssetsProps = {
    assets: (string | AssetEntry)[];
    /**
     * Loader classes per type. `ktx2` and `gltf` have no default: pass the class your hooks use,
     * e.g. `KTX2Loader` and `GLTFLoader` from three-stdlib for drei's useKTX2 / useGLTF.
     */
    loaders?: Partial<Record<AssetType, LoaderClass>>;
    /** loader extensions per type, applied before the per-asset `extensions` */
    extensions?: Partial<Record<AssetType, Extensions>>;
    /** folder with basis_transcoder.js and .wasm, self-hosted from three/examples/jsm/libs/basis. Required for ktx2 */
    transcoderPath?: string;
    /** upload textures to the GPU as they arrive (gl.initTexture), and compile glTF scenes where three supports compileAsync */
    warmup?: boolean;
    /**
     * "auto": the deferred group starts when the critical group is ready. "manual": it waits for `loadDeferred()`,
     * for instance until an intro animation has finished, so its downloads and uploads don't compete with it.
     */
    deferred?: 'auto' | 'manual';
    onReady?: () => void;
};
export { inferType };
/**
 * Compile the shaders of everything in the global scene, hidden objects included (three's compile() skips them).
 * Call it while a loading screen covers the canvas, once the scenes that use the critical assets have mounted:
 * otherwise each material compiles in the first frame that draws it, often the first frame of an animation.
 * Uses compileAsync where three has it (r158+). Needs a mounted <PreloadAssets>.
 */
export declare function compileScene(): Promise<void>;
/** Start the deferred group of a <PreloadAssets deferred="manual">. Before `ready`, it starts at `ready`. */
export declare function loadDeferred(): void;
/**
 * Loads a manifest of assets inside the GlobalCanvas, with a reliable ready signal (`usePreloader`, `assetsReady()`).
 * Critical assets start at once. Deferred assets start when every critical asset has settled.
 * Place it before the content that reads the assets, so its requests go out first.
 */
export declare function PreloadAssets(props: PreloadAssetsProps): null;
