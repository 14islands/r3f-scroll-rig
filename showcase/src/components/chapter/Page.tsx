import { use, type ReactNode } from 'react'

import { introDone } from '../../hooks/intro'

/**
 * Every page renders inside one. The first page suspends until the loader is done, which keeps
 * react-page-transitions in its "appear-suspended" state: the entrance plays when the loader leaves.
 */
export function Page({ children, className }: { children: ReactNode; className?: string }) {
  use(introDone)
  return <article className={className}>{children}</article>
}
