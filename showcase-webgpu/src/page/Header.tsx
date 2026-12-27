import { useEffect } from 'react'
import { useScrollRig } from '@14islands/r3f-scroll-rig'
import { useSand } from '../sand/world'

const format = (n: number) => n.toLocaleString('en-US')

export function Header({ on, onToggle }: { on: boolean; onToggle?: () => void }) {
  const { grains, counts, xray, awake, ...sand } = useSand()
  const { isCanvasAvailable } = useScrollRig()
  // a phone can take the GPU away from a page in the background
  const status = sand.status === 'running' && !isCanvasAvailable ? 'lost' : sand.status
  const toggleXray = () => useSand.setState((s) => ({ xray: !s.xray }))

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === 'x' && !(event.target as HTMLElement).isContentEditable) toggleXray()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  return (
    <header className="header">
      <a className="header-name" href="https://github.com/14islands/r3f-scroll-rig">
        Scroll Rig 9
      </a>
      <p className="header-status" role="status">
        {status === 'loading' && 'Fetching sand'}
        {status === 'unavailable' && 'This browser has no WebGPU, so you see the plain HTML page'}
        {status === 'lost' && 'The browser took the GPU away, so you see the plain HTML page'}
        {status === 'off' && 'The plain HTML page'}
        {status === 'running' && (
          <>
            {format(grains)} grains,{' '}
            {counts.held ? `${format(counts.held)} in place` : `${format(counts.loose)} falling`}
            {awake ? '' : ', GPU idle'}
          </>
        )}
      </p>
      <div className="header-switches">
        {on && (
          <button type="button" aria-pressed={xray} onClick={toggleXray}>
            X-ray
          </button>
        )}
        {onToggle && (
          <button type="button" aria-pressed={on} onClick={onToggle}>
            Sand
          </button>
        )}
      </div>
    </header>
  )
}
