import type Lenis from 'lenis';
import { ScrollCallback, ScrollData, ScrollToTarget, ScrollToConfig } from './scrollbar/SmoothScrollbarTypes';
type CanvasUser = {
    instance?: number;
    priority: number;
    props: Record<string, any>;
};
export type CanvasChild = {
    mesh: any;
    props: Record<string, any>;
    instances: number;
    users: CanvasUser[];
    base: Record<string, any>;
};
interface ScrollRigStore {
    debug: boolean;
    scaleMultiplier: number;
    globalRender: boolean;
    globalPriority: number;
    globalClearDepth: boolean;
    isCanvasAvailable: boolean;
    isContextLost: boolean;
    hasSmoothScrollbar: boolean;
    canvasChildren: Record<string, CanvasChild>;
    updateCanvas: (key: string, newProps: any, instance?: number) => void;
    renderToCanvas: (key: string, mesh: any, props: any, instance?: number, priority?: number) => void;
    removeFromCanvas: (key: string, dispose: boolean, instance?: number) => void;
    pageReflow: number;
    requestReflow: () => void;
    scroll: ScrollData;
    __lenis: Lenis | undefined;
    scrollTo: (target: ScrollToTarget, options?: ScrollToConfig) => void;
    onScroll: (cb: ScrollCallback) => () => void;
}
declare const useCanvasStore: import("zustand").UseBoundStore<import("zustand").StoreApi<ScrollRigStore>>;
export { useCanvasStore };
