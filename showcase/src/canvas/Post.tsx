import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { EffectComposer } from '@react-three/postprocessing'
import type { Color } from 'three'

import { invalidate } from './invalidate'
import { FinishEffect, CurtainEffect, PrintEffect } from './effects'
import { motion } from './motion'
import { stage } from './stage'
import { useUI } from '../hooks/useUI'

const MODES = { none: 0, halftone: 1, dither: 2, pixel: 3 } as const

/**
 * Post processing for the whole GlobalCanvas.
 *
 * The rig's own render pass is off (`<GlobalCanvas globalRender={false}>`). EffectComposer renders the global scene
 * at priority 10. ScrollScenes move their meshes at priority 0 when the global render is off, but they hand their
 * children `priority` 1 (StickyScrollScene positions its mesh there), so the composer has to come later or it draws
 * last frame's positions. In `frameloop="demand"` a stale frame stays on screen once scrolling stops.
 * ViewportScrollScenes draw straight to the screen with `priority={11}` so the composer doesn't paint over them.
 */
export const RENDER_PRIORITY = 10
export const VIEWPORT_PRIORITY = 11

export function Post() {
  const finish = useMemo(() => new FinishEffect(), [])
  const curtain = useMemo(() => new CurtainEffect(), [])
  const print = useMemo(() => new PrintEffect(), [])
  const mode = useUI((s) => s.post)
  const amount = useUI((s) => s.postAmount)

  useEffect(() => {
    print.uniforms.get('uMode')!.value = MODES[mode]
    print.uniforms.get('uAmount')!.value = amount
    // uniforms are plain objects: R3F can't see this change, and nothing else may be asking for frames
    invalidate()
  }, [mode, amount, print])

  useEffect(() => () => [finish, curtain, print].forEach((e) => e.dispose()), [finish, curtain, print])

  useFrame(({ gl }) => {
    // page background: the clear color follows the theme of the current chapter
    gl.setClearColor(stage.bg, 1)

    finish.uniforms.get('uVelocity')!.value = motion.norm
    finish.uniforms.get('uGrain')!.value = 0.055

    curtain.uniforms.get('uProgress')!.value = stage.curtain
    ;(curtain.uniforms.get('uColor')!.value as Color).copy(stage.curtainColor)
  }, -1)

  return (
    <EffectComposer renderPriority={RENDER_PRIORITY} multisampling={4}>
      {mode !== 'none' ? <primitive object={print} dispose={null} /> : null}
      <primitive object={finish} dispose={null} />
      <primitive object={curtain} dispose={null} />
    </EffectComposer>
  )
}
