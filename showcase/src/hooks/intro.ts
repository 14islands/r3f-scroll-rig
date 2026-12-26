// Pages wait for the loader: suspending on this promise holds the first page in its "appear-suspended" state, so its
// entrance plays when the loader leaves instead of underneath it.
import { useUI } from './useUI'

let resolveIntro: () => void
export const introDone = new Promise<void>((resolve) => (resolveIntro = resolve))

export function finishIntro() {
  const tracked = introDone as Promise<void> & { status?: string; value?: void }
  if (tracked.status === 'fulfilled') return
  // React's use() reads these: later pages render without suspending at all
  tracked.status = 'fulfilled'
  tracked.value = undefined
  useUI.setState({ introDone: true })
  resolveIntro()
}
