import React from 'react'

// A built-in material: WebGPURenderer can't run a ShaderMaterial
export const DebugMesh = ({ scale }: { scale: [x: number, y: number, z: number] }) => (
  <mesh scale={scale}>
    <planeGeometry />
    <meshBasicMaterial color="hotpink" opacity={0.5} toneMapped={false} transparent />
  </mesh>
)
