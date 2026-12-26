import { create } from 'zustand'
import { config } from './config'
import type Lenis from 'lenis'

import { ScrollCallback, ScrollData, ScrollToTarget, ScrollToConfig } from './scrollbar/SmoothScrollbarTypes'

// One canvas child can have several users (UseCanvas/useCanvas with the same id), for instance one pre-rendered
// in the GlobalCanvas children and one on each page that uses it. Each user keeps its own props and the child
// gets them merged, so a user's props never depend on which user happened to update last:
// - users on the page override users inside the canvas (a pre-rendered instance is a default)
// - among those, the most recently mounted user wins
// - props set by users that have unmounted stay underneath (as before, props accumulate)
type CanvasUser = { instance?: number; priority: number; props: Record<string, any> }

export type CanvasChild = {
  mesh: any
  props: Record<string, any> // merged props passed to the child
  instances: number // number of mounted users
  users: CanvasUser[] // lowest priority first
  base: Record<string, any> // props left by users that unmounted
}

function mergeProps(base: Record<string, any>, users: CanvasUser[], inactive: boolean) {
  return Object.assign({}, base, ...users.map((user) => user.props), { inactive })
}

// a call without an instance (direct store use) acts on the most recent anonymous user, or else the top user
function findUser(users: CanvasUser[], instance?: number) {
  for (let i = users.length - 1; i >= 0; i--) if (users[i].instance === instance) return i
  return instance === undefined ? users.length - 1 : -1
}

function withoutInactive({ inactive, ...props }: Record<string, any>) {
  return props
}

interface ScrollRigStore {
  debug: boolean
  scaleMultiplier: number
  globalRender: boolean
  globalPriority: number
  globalClearDepth: boolean
  isCanvasAvailable: boolean
  isContextLost: boolean
  hasSmoothScrollbar: boolean
  canvasChildren: Record<string, CanvasChild>
  updateCanvas: (key: string, newProps: any, instance?: number) => void
  renderToCanvas: (key: string, mesh: any, props: any, instance?: number, priority?: number) => void
  removeFromCanvas: (key: string, dispose: boolean, instance?: number) => void
  pageReflow: number
  requestReflow: () => void
  scroll: ScrollData
  __lenis: Lenis | undefined
  scrollTo: (target: ScrollToTarget, options?: ScrollToConfig) => void
  onScroll: (cb: ScrollCallback) => () => void
}

const useCanvasStore = create<ScrollRigStore>((set) => ({
  // //////////////////////////////////////////////////////////////////////////
  // GLOBAL ScrollRig STATE
  // //////////////////////////////////////////////////////////////////////////
  debug: false,
  scaleMultiplier: config.DEFAULT_SCALE_MULTIPLIER,

  globalRender: true,
  globalPriority: config.PRIORITY_GLOBAL,
  globalClearDepth: false,

  // true if WebGL initialized without errors, and the browser hasn't taken it away since
  isCanvasAvailable: false,

  // true while the browser has taken WebGL away: isCanvasAvailable is false, but the canvas is still mounted
  isContextLost: false,

  // true if <VirtualScrollbar> is currently enabled
  hasSmoothScrollbar: false,

  // map of all components to render on the global canvas
  canvasChildren: {},

  // add component to canvas
  renderToCanvas: (key, mesh, props = {}, instance, priority = 1) =>
    set(({ canvasChildren }) => {
      const child = canvasChildren[key]
      const user = { instance, priority, props: withoutInactive(props) }
      const others = child?.users.filter((u) => instance === undefined || u.instance !== instance) || []
      // above every user with the same or lower priority
      let index = others.length
      while (index > 0 && others[index - 1].priority > priority) index--
      const users = [...others.slice(0, index), user, ...others.slice(index)]
      const base = child ? child.base : {}
      return {
        canvasChildren: {
          ...canvasChildren,
          // already mounted by another user: keep the mesh
          [key]: {
            mesh: child ? child.mesh : mesh,
            props: mergeProps(base, users, false),
            instances: users.length,
            users,
            base,
          },
        },
      }
    }),

  // pass new props to a canvas component
  updateCanvas: (key, newProps, instance) =>
    // @ts-ignore
    set(({ canvasChildren }) => {
      const child = canvasChildren[key]
      if (!child) return
      const index = findUser(child.users, instance)
      // a user that has unmounted
      if (index === -1 && child.users.length) return
      if (index === -1) {
        // no mounted users (inactive): update the props it keeps
        const base = { ...child.base, ...newProps }
        return {
          canvasChildren: { ...canvasChildren, [key]: { ...child, base, props: { ...child.props, ...newProps } } },
        }
      }
      const users = [...child.users]
      users[index] = { ...users[index], props: { ...users[index].props, ...newProps } }
      const props = mergeProps(child.base, users, !!child.props.inactive)
      return { canvasChildren: { ...canvasChildren, [key]: { ...child, props, users } } }
    }),

  // remove component from canvas
  removeFromCanvas: (key, dispose = true, instance) =>
    set(({ canvasChildren }) => {
      const child = canvasChildren[key]
      if (!child) return { canvasChildren }
      const index = findUser(child.users, instance)
      if (index === -1) return { canvasChildren }
      const users = child.users.filter((_, i) => i !== index)
      if (!users.length && dispose) {
        // unmount since no longer used
        const { [key]: _omit, ...obj } = canvasChildren // make a separate copy of the obj and omit
        return { canvasChildren: obj }
      }
      // keep what the leaving user set underneath the remaining users, unless they set it too
      const base = withoutInactive(mergeProps(child.base, child.users, false))
      users.forEach((user) => Object.keys(user.props).forEach((prop) => delete base[prop]))
      // with no users left (dispose=false), tell it that it is "inactive"
      const props = mergeProps(base, users, !users.length)
      return { canvasChildren: { ...canvasChildren, [key]: { ...child, props, instances: users.length, users, base } } }
    }),

  // Used to ask components to re-calculate their positions after a layout reflow
  pageReflow: 0,
  requestReflow: () => {
    set((state) => {
      return { pageReflow: state.pageReflow + 1 }
    })
  },

  // keep track of scrollbar
  scroll: {
    y: 0,
    x: 0,
    limit: 0,
    velocity: 0,
    progress: 0,
    direction: 0,
    scrollDirection: undefined,
  },
  __lenis: undefined,
  scrollTo: () => {},
  onScroll: () => () => {},
}))

export { useCanvasStore }
