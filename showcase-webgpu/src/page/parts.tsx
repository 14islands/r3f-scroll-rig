import { useRef, type CSSProperties, type JSX, type ReactNode } from 'react'
import { styles, UseCanvas } from '@14islands/r3f-scroll-rig'

import { photo, type PhotoId } from './photos'
import { PhotoPlace } from '../sand/Places'
import type { Shape } from '../sand/glyphs'
import { Solid, StickySolid } from '../sand/Solid'

/** A normal <img>. With the canvas it's hidden, and sand takes its place */
export function Photo({
  id,
  station,
  large,
  className = '',
}: {
  id: PhotoId
  station: number
  large?: boolean
  className?: string
}) {
  const image = useRef<HTMLImageElement>(null)
  const { src, large: big, alt } = photo(id)
  return (
    <figure className={`photo ${className}`}>
      <img ref={image} src={large ? big : src} alt={alt} className={styles.hiddenWhenSmooth} draggable={false} />
      <UseCanvas>
        <PhotoPlace track={image} station={station} />
      </UseCanvas>
    </figure>
  )
}

/** Text that sand can land on. Large text in the shape of its letters, small text in `lines` */
export function SolidText({
  as: Tag = 'p',
  shape,
  sticky,
  children,
  ...props
}: {
  as?: 'p' | 'h2' | 'h3' | 'pre'
  shape?: Shape
  sticky?: boolean
  children: ReactNode
  className?: string
  style?: CSSProperties
}): JSX.Element {
  const element = useRef<any>(null)
  return (
    <>
      <Tag ref={element} {...props}>
        {children}
      </Tag>
      <UseCanvas>
        {sticky ? <StickySolid track={element} shape={shape} /> : <Solid track={element} shape={shape} />}
      </UseCanvas>
    </>
  )
}
