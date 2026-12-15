import type { AssetType } from './store'

export function inferType(url: string): AssetType {
  const ext = url.split(/[?#]/)[0].split('.').pop()!.toLowerCase()
  if (ext === 'ktx2') return 'ktx2'
  if (ext === 'glb' || ext === 'gltf') return 'gltf'
  if (['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif'].includes(ext)) return 'texture'
  return 'file'
}
