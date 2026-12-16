import { Suspense, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { ScrollScene } from '@14islands/r3f-scroll-rig'
import { WebGLText } from '@14islands/r3f-scroll-rig/powerups'

import { motion } from '../canvas/motion'
import { stage } from '../canvas/stage'

const FONT = import.meta.env.BASE_URL + 'fonts/InterTight-Medium.woff'

/**
 * A DOM heading drawn by troika-three-text (WebGLText from the powerups). WebGLText copies size, line height,
 * letter spacing, alignment and colour from the element's computed style; the DOM text stays for layout and
 * selection with `styles.transparentColorWhenSmooth`. Scroll velocity bends the lines around a cylinder.
 */
export function TextScene({ track, curve = 1 }: { track: RefObject<HTMLElement>; curve?: number }) {
  return (
    <ScrollScene track={track as any} inViewportMargin="20%">
      {(props) => (
        <Suspense fallback={null}>
          <CurvedText el={track} curve={curve} {...props} />
        </Suspense>
      )}
    </ScrollScene>
  )
}

function CurvedText({ el, scale, curve, scrollState }: any) {
  const text = useRef<any>(null)
  useFrame(() => {
    const t = text.current
    if (!t) return
    const v = motion.norm * curve
    // a radius proportional to the line width: small velocity, nearly flat
    t.curveRadius = Math.abs(v) > 0.002 ? (scale[0] * 0.9) / v : 0
    t.fillOpacity = stage.pageOpacity * Math.min(1, Math.max(0, scrollState.visibility * 2))
  })
  return (
    // React 19 passes `ref` as a prop: WebGLText spreads it onto drei's <Text>
    <WebGLText {...({ ref: text } as object)} el={el} scale={scale} font={FONT}>
      {el.current?.textContent}
    </WebGLText>
  )
}
