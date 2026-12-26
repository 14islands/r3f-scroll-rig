import type { AnchorHTMLAttributes, MouseEvent } from 'react'
import { navigate } from './router'

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & {
  to: string
  // passed to setPageTransitionData() for a contextual transition
  data?: unknown
}

export function Link({ to, data, onClick, children, ...props }: Props) {
  const href = import.meta.env.BASE_URL.replace(/\/$/, '') + to
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e)
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    navigate(to, data)
  }
  return (
    <a href={href} onClick={handle} {...props}>
      {children}
    </a>
  )
}
