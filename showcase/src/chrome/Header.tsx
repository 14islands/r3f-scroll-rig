import { useEffect } from 'react'

import { Link } from '../router/Link'
import { useRoute } from '../router/router'
import { chapters } from '../data/chapters'
import { useUI } from '../hooks/useUI'
import { Menu, MenuButton } from './Menu'
import s from './Header.module.css'

export function Header() {
  const route = useRoute()
  const { enhanced, proxies, grid, introDone, set } = useUI()

  // G toggles the grid, P the proxies
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'g') useUI.setState((s) => ({ grid: !s.grid }))
      if (e.key === 'p') useUI.setState((s) => ({ proxies: !s.proxies }))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const toggles = (
    <>
      <Toggle label="WebGL" on={enhanced} onClick={() => set({ enhanced: !enhanced })} />
      <Toggle label="Proxies" hint="P" on={proxies} onClick={() => set({ proxies: !proxies })} />
      <Toggle label="Grid" hint="G" on={grid} onClick={() => set({ grid: !grid })} />
    </>
  )

  return (
    <>
      <header className={`${s.header} grid`} data-hidden={!introDone} inert={!introDone}>
        <Link to="/" className={s.mark} aria-label="Scroll Rig specimen, index">
          <span className={s.glyph} aria-hidden />
          <span className="t-label">
            r3f-scroll-rig
            <span className={`${s.sub} fg-3`}> / Specimen 9.0</span>
          </span>
        </Link>

        <nav className={s.nav} aria-label="Chapters">
          {chapters.map((c) => (
            <Link
              key={c.path}
              to={c.path}
              className={`${s.item} t-label`}
              aria-current={route === c.path ? 'page' : undefined}
            >
              <span className={s.num}>{c.number}</span>
              <span className={s.title}>{c.title}</span>
            </Link>
          ))}
        </nav>

        <div className={s.toggles}>
          <div className={s.desktop}>{toggles}</div>
          <MenuButton />
        </div>
      </header>
      <Menu>{toggles}</Menu>
    </>
  )
}

function Toggle({ label, hint, on, onClick }: { label: string; hint?: string; on: boolean; onClick: () => void }) {
  return (
    <button className={`${s.toggle} t-label`} aria-pressed={on} onClick={onClick} title={hint && `Shortcut: ${hint}`}>
      <span className={s.led} aria-hidden />
      {label}
    </button>
  )
}
