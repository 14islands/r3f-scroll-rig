import type { ReactNode } from 'react'

/** Text that rises line by line when its page enters (see .reveal in global.css). One child per line. */
export function Lines({ children, start = 0 }: { children: ReactNode[] | ReactNode; start?: number }) {
  const lines = Array.isArray(children) ? children : [children]
  return (
    <>
      {lines.map((line, i) => (
        <span key={i} className="reveal">
          <span style={{ ['--i' as string]: i + start }}>{line}</span>
        </span>
      ))}
    </>
  )
}
