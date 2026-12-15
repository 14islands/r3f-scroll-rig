// Post processing: GlobalCanvas globalRender={false} with a three.js EffectComposer that inverts colors.
// The boxes' data-gl colors are inverted so the standard alignment check applies to the composited output.
import React, { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { TestCanvas, rig } from '../harness'
import { Boxes, TestScrollbar } from './basic'

const InvertShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      // keep the background transparent
      gl_FragColor = vec4((1.0 - c.rgb) * c.a, c.a);
    }`,
}

function Effects() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const composer = useMemo(() => {
    const composer = new EffectComposer(gl)
    composer.addPass(new RenderPass(scene, camera))
    composer.addPass(new ShaderPass(InvertShader))
    return composer
  }, [gl, scene, camera])
  useEffect(() => composer.setSize(size.width, size.height), [composer, size])
  useEffect(() => () => composer.dispose?.(), [composer])
  // priority 1: after the scroll scenes moved their content, and takes over rendering from R3F
  useFrame(() => {
    composer.render()
    rig.count('composer')
  }, 1)
  return null
}

export default function Post() {
  return (
    <>
      <TestCanvas globalRender={false}>
        <Effects />
      </TestCanvas>
      <TestScrollbar />
      <Boxes invertColors />
    </>
  )
}
