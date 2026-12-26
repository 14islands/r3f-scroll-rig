import { useUI } from '../hooks/useUI'
import s from './GridOverlay.module.css'

/** The 12 column grid every layout snaps to. Toggle with G. */
export function GridOverlay() {
  const on = useUI((s) => s.grid)
  return (
    <div className={`${s.overlay} grid`} data-on={on} aria-hidden>
      {Array.from({ length: 12 }, (_, i) => (
        <span key={i} className={s.col} style={{ transitionDelay: `${i * 22}ms` }}>
          <span className="t-label">{String(i + 1).padStart(2, '0')}</span>
        </span>
      ))}
    </div>
  )
}
