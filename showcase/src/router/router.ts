// A tiny history router. The showcase only needs pushState, popstate and the current path,
// plus the scroll position of each page for back/forward navigation.
import { useSyncExternalStore } from 'react'
import { setPageTransitionData } from '@14islands/react-page-transitions'

const base = import.meta.env.BASE_URL.replace(/\/$/, '')

function read() {
  const path = window.location.pathname.slice(base.length) || '/'
  return path.length > 1 ? path.replace(/\/$/, '') : path
}

let current = read()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

// scroll positions per path, restored on history navigation (see <PreserveScroll>)
export const savedScroll: Record<string, number> = {}
// true while the current navigation came from the back/forward buttons
export const navigation = { isPop: false }

if (typeof window !== 'undefined') {
  window.history.scrollRestoration = 'manual'
  window.addEventListener('popstate', () => {
    savedScroll[current] = window.scrollY
    navigation.isPop = true
    setPageTransitionData(null)
    current = read()
    emit()
  })
}

export function navigate(path: string, data: unknown = null) {
  if (path === current) return
  savedScroll[current] = window.scrollY
  navigation.isPop = false
  // contextual transitions: read by usePageTransition() in the exiting and entering page
  setPageTransitionData(data)
  window.history.pushState(null, '', base + path)
  current = path
  emit()
}

export const currentPath = () => current

const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

export function useRoute() {
  return useSyncExternalStore(subscribe, () => current)
}
