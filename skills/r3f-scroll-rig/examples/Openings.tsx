/**
 * Openings that scroll past a photo that stands still on screen. No WebGL on purpose: during a touch scroll any script is
 * a frame late, and a photo drawn into the canvas would shake. The browser holds this one.
 *
 * The section starts at the left edge of the screen. Positions are in vw and vh.
 */
export function Openings({
  src,
  alt,
  height,
  openings,
}: {
  src: string
  alt: string
  height: number
  openings: { left: number; top: number; width: number; height: number }[]
}) {
  return (
    <section style={{ position: 'relative', height: `${height}vh` }}>
      {openings.map((o, i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: `${o.left}vw`,
            top: `${o.top}vh`,
            width: `${o.width}vw`,
            height: `${o.height}vh`,
            overflow: 'clip', // `hidden` would become the scroll container that the photo sticks to
          }}
        >
          {/* as wide as the screen, and a screen taller than the opening on both ends: the photo already stands still
              when the first pixel of it shows */}
          <div
            style={{ position: 'absolute', top: '-100lvh', bottom: '-100lvh', left: `${-o.left}vw`, width: '100vw' }}
          >
            <img
              src={src}
              alt={i ? '' : alt}
              style={{
                display: 'block',
                position: 'sticky',
                top: 0,
                width: '100%',
                height: '100lvh',
                objectFit: 'cover',
              }}
            />
          </div>
        </div>
      ))}
    </section>
  )
}
