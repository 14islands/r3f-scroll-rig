import { useRef, type ComponentType, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { UseCanvas, ViewportScrollScene, useScrollRig } from '@14islands/r3f-scroll-rig'
import type { ViewportScrollSceneChildProps } from '@14islands/r3f-scroll-rig'
import { usePageTransition } from '@14islands/react-page-transitions'
import { VIEWPORT_PRIORITY } from '../../canvas/Post'
import s from './ViewportFrame.module.css'

export type ViewportContentProps = ViewportScrollSceneChildProps & { visible: boolean; [key: string]: any }

type Props = {
  content: ComponentType<ViewportContentProps>
  ratio?: number
  label?: string
  margin?: number
  orthographic?: boolean
  camera?: Record<string, unknown>
  className?: string
  style?: CSSProperties
  children?: ReactNode // DOM overlay; keep it pointer-events: none, R3F only picks events whose target is the frame
  [key: string]: any // tunneled to the content
}

/**
 * The DOM half of a ViewportScrollScene: a sized frame, and the scene tunneled into the canvas.
 *
 * Viewports draw straight to the screen after the post-processing pass (priority 11, see Post.tsx), so the page
 * transition curtain can't cover them. They stay hidden until the page has finished entering, and hide as soon as it
 * starts to leave. `hud` clears depth inside the viewport first: the composer leaves the screen's depth buffer as it
 * was in the previous frame.
 */
export function ViewportFrame({
  content,
  ratio = 16 / 9,
  label,
  margin = 0,
  orthographic,
  camera,
  className,
  style,
  children,
  ...props
}: Props) {
  const el = useRef<HTMLDivElement>(null)
  const { hasSmoothScrollbar } = useScrollRig()
  const { transitionState } = usePageTransition()
  const visible = transitionState === 'entered' || transitionState === 'appeared'

  return (
    <div
      ref={el}
      className={[s.frame, className].filter(Boolean).join(' ')}
      style={{ aspectRatio: String(ratio), ...style }}
      data-proxy={label ?? 'ViewportScrollScene'}
    >
      {children}
      {hasSmoothScrollbar && (
        <UseCanvas
          track={el}
          content={content}
          margin={margin}
          orthographic={orthographic}
          camera={camera}
          visible={visible}
          {...props}
        >
          <ViewportCanvas track={el as RefObject<HTMLElement>} />
        </UseCanvas>
      )}
    </div>
  )
}

function ViewportCanvas({ track, content: Content, margin, orthographic, camera, visible, ...props }: any) {
  return (
    <ViewportScrollScene
      track={track}
      margin={margin}
      orthographic={orthographic}
      camera={camera}
      visible={visible}
      priority={VIEWPORT_PRIORITY}
      hud
      inViewportMargin="10%"
    >
      {(state) => <Content {...state} {...props} visible={visible} />}
    </ViewportScrollScene>
  )
}
