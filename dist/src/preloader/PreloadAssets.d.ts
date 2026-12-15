import type { Loader } from 'three';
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
    /** called with the loaded asset before it is uploaded to the GPU, for instance to set colorSpace or flipY */
    configure?: (asset: any) => void;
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
    onReady?: () => void;
};
export { inferType };
/**
 * Loads a manifest of assets inside the GlobalCanvas, with a reliable ready signal (`usePreloader`, `assetsReady()`).
 * Critical assets start at once. Deferred assets start when every critical asset has settled.
 * Place it before the content that reads the assets, so its requests go out first.
 */
export declare function PreloadAssets(props: PreloadAssetsProps): null;
