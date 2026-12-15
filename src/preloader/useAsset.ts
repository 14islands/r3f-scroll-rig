import { invalidate } from '@react-three/fiber'

import { useLayoutEffect } from '../hooks/useIsomorphicLayoutEffect'
import { usePreloader } from './store'

/**
 * The asset loaded by `<PreloadAssets>` for `url`, or `undefined` while it loads (or if it failed).
 * Never suspends: render the mesh once the asset is there, and the rest of the canvas keeps rendering meanwhile.
 *
 *   const texture = useAsset<Texture>('/hero.ktx2')
 *   return texture ? <mesh>...<meshBasicMaterial map={texture} /></mesh> : null
 */
export function useAsset<T = any>(url: string): T | undefined {
  const data = usePreloader((s) => (s.assets[url]?.status === 'loaded' ? s.assets[url].data : undefined))
  // frameloop="demand": draw the frame that shows it
  useLayoutEffect(() => {
    if (data) invalidate()
  }, [data])
  return data
}
