import { useEffect, type ReactNode } from 'react'
import { useScrollbar } from '@14islands/r3f-scroll-rig'

import { chapters, wordOf } from '../data/chapters'
import { useUI } from '../hooks/useUI'
import { Link } from '../router/Link'
import { useRoute } from '../router/router'
import s from './Menu.module.css'

export function MenuButton() {
  const open = useUI((state) => state.menu)
  return (
    <button
      className={`${s.button} t-label`}
      aria-expanded={open}
      aria-controls="menu"
      onClick={() => useUI.setState({ menu: !open })}
    >
      {open ? 'Close' : 'Menu'}
      <span className={s.lines} aria-hidden />
    </button>
  )
}

/** The chapters on a small screen. The page underneath can't scroll or take focus while it's open. */
export function Menu({ children }: { children: ReactNode }) {
  const open = useUI((state) => state.menu)
  const route = useRoute()
  const { __lenis } = useScrollbar()

  useEffect(() => useUI.setState({ menu: false }), [route])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && useUI.setState({ menu: false })
    window.addEventListener('keydown', onKey)
    document.documentElement.style.overflow = 'hidden'
    __lenis?.stop()
    return () => {
      window.removeEventListener('keydown', onKey)
      document.documentElement.style.overflow = ''
      __lenis?.start()
    }
  }, [open])

  return (
    <div id="menu" className={s.menu} data-open={open} inert={!open}>
      <nav className={s.list} aria-label="Chapters">
        {[{ path: '/', title: 'Index', number: '00' }, ...chapters].map((c, i) => (
          <Link
            key={c.path}
            to={c.path}
            style={{ ['--i' as string]: i }}
            aria-current={route === c.path ? 'page' : undefined}
            // the current page: nothing to navigate to
            onClick={() => useUI.setState({ menu: false })}
          >
            <span className="t-label">{c.number}</span>
            <span>{c.title}</span>
            <span className={`${s.pair} t-label`}>
              {wordOf(c.path).front} / {wordOf(c.path).side}
            </span>
          </Link>
        ))}
      </nav>
      <div className={s.toggles}>{children}</div>
    </div>
  )
}
