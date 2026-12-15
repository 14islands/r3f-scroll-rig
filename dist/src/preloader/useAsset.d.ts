/**
 * The asset loaded by `<PreloadAssets>` for `url`, or `undefined` while it loads (or if it failed).
 * Never suspends: render the mesh once the asset is there, and the rest of the canvas keeps rendering meanwhile.
 *
 *   const texture = useAsset<Texture>('/hero.ktx2')
 *   return texture ? <mesh>...<meshBasicMaterial map={texture} /></mesh> : null
 *
 * For an array entry, pass the same array: `useAsset<Texture[]>([a, b])`.
 */
export declare function useAsset<T = any>(url: string | string[]): T | undefined;
