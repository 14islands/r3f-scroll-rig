import { Suspense, useRef, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { ScrollScene, UseCanvas, useImageAsTexture, useScrollRig, styles } from '@14islands/r3f-scroll-rig'
import { ParallaxScrollScene } from '@14islands/r3f-scroll-rig/powerups'
import { SRGBColorSpace } from 'three'

import { aspect, images, small, srcSet, type ImageId } from '../data/images'
import { ImagePlane, type ImageSettings } from '../webgl/ImagePlane'
import s from './Figure.module.css'

type FigureProps = ImageSettings & {
  image: ImageId
  ratio?: number // width / height of the frame, defaults to the photo's
  sizes?: string
  caption?: ReactNode
  label?: string // shown on the proxy outline
  className?: string
  style?: CSSProperties
  inViewportMargin?: string
  hideOffscreen?: boolean
  debug?: boolean // ScrollScene draws its DebugMesh over the image
  speed?: number // renders through ParallaxScrollScene (powerups) instead: 1 is no parallax
  frameRef?: RefObject<HTMLDivElement | null>
  children?: ReactNode // overlays inside the frame (labels, readouts)
}

/**
 * A photo, progressively enhanced.
 *
 * Without WebGL (or with smooth scroll off) it's a plain responsive <img>. With the canvas, the <img> is hidden
 * (styles.hiddenWhenSmooth) and becomes the texture for an ImagePlane that a ScrollScene keeps on top of it.
 * The DOM keeps the layout, the alt text and the loading; the canvas only draws.
 */
export function Figure({
  image,
  ratio,
  sizes = '(max-width: 800px) 100vw, 50vw',
  caption,
  label,
  className,
  style,
  inViewportMargin,
  hideOffscreen,
  debug,
  speed,
  frameRef,
  children,
  ...settings
}: FigureProps) {
  const own = useRef<HTMLDivElement>(null!)
  const el = (frameRef ?? own) as RefObject<HTMLDivElement>
  const img = useRef<HTMLImageElement>(null!)
  const { hasSmoothScrollbar } = useScrollRig()
  const info = images[image]

  return (
    <figure className={[s.figure, className].filter(Boolean).join(' ')} style={style}>
      <div
        ref={el}
        className={s.frame}
        style={{ aspectRatio: String(ratio ?? aspect(image)) }}
        data-proxy={label ?? `ScrollScene · ${image}`}
      >
        <img
          ref={img}
          className={styles.hiddenWhenSmooth}
          src={small(image)}
          srcSet={srcSet(image)}
          sizes={sizes}
          alt={info.alt}
          width={info.width}
          height={info.height}
          crossOrigin="anonymous"
          decoding="async"
        />
        {children}
      </div>
      {caption && <figcaption className={`${s.caption} t-label`}>{caption}</figcaption>}

      {hasSmoothScrollbar && (
        // Everything on UseCanvas is tunneled to its child and stays reactive
        <UseCanvas {...settings} inViewportMargin={inViewportMargin} hideOffscreen={hideOffscreen} debug={debug}>
          {speed === undefined ? (
            <FigureScene track={el} img={img} />
          ) : (
            <ParallaxFigureScene track={el} img={img} speed={speed} />
          )}
        </UseCanvas>
      )}
    </figure>
  )
}

// Canvas side. Defined at the top level (not inline in UseCanvas) so HMR works.
type FigureSceneProps = ImageSettings & {
  track: RefObject<HTMLElement>
  img: RefObject<HTMLImageElement>
  inViewportMargin?: string
  hideOffscreen?: boolean
  debug?: boolean
}

export function FigureScene({
  track,
  img,
  inViewportMargin = '25%',
  hideOffscreen,
  debug,
  ...settings
}: FigureSceneProps) {
  return (
    <ScrollScene track={track as any} inViewportMargin={inViewportMargin} hideOffscreen={hideOffscreen} debug={debug}>
      {(props) => (
        // the texture suspends until the <img> has loaded: a boundary per image keeps the rest on screen
        <Suspense fallback={null}>
          <DomImage img={img} {...props} {...settings} />
        </Suspense>
      )}
    </ScrollScene>
  )
}

export function ParallaxFigureScene({ track, img, speed = 1, ...settings }: FigureSceneProps & { speed?: number }) {
  return (
    <ParallaxScrollScene track={track} speed={speed}>
      {(props: any) => (
        <Suspense fallback={null}>
          <DomImage img={img} {...props} {...settings} />
        </Suspense>
      )}
    </ParallaxScrollScene>
  )
}

export function DomImage({ img, ...props }: any) {
  // uploads whatever the browser picked from srcset (img.currentSrc)
  const texture = useImageAsTexture(img)
  // before the upload in useImageAsTexture's effect, so it goes to the GPU once, as sRGB
  texture.colorSpace = SRGBColorSpace
  return <ImagePlane texture={texture} {...props} />
}
