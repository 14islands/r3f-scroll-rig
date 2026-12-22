import { useScrollbar } from '@14islands/r3f-scroll-rig'

type Options = { duration?: number; easing?: (t: number) => number; offset?: number }

/** scrollTo() of the rig, or the browser's when smooth scrolling is off */
export function useScrollTo() {
  const { enabled, scrollTo } = useScrollbar()
  return (target: number | string, options: Options = {}) => {
    // the published types know one argument: the options are in the next release
    if (enabled) return (scrollTo as (t: number | string, o?: Options) => void)(target, options)
    if (typeof target === 'number') window.scrollTo({ top: target, behavior: 'smooth' })
    else document.querySelector(target)?.scrollIntoView({ behavior: 'smooth' })
  }
}
