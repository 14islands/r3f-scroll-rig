import React, { ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
type CanvasProps = React.ComponentProps<typeof Canvas>;
interface IGlobalCanvas extends Omit<CanvasProps, 'children'> {
    children?: ReactNode | ((globalChildren: ReactNode) => ReactNode);
    as?: any;
    orthographic?: boolean;
    onError?: (props: any) => void;
    camera?: any;
    debug?: boolean;
    scaleMultiplier?: number;
    globalRender?: boolean;
    globalPriority?: number;
    globalClearDepth?: boolean;
    /**
     * Makes the canvas part of the page, so meshes stay on their elements during native scrolling. "touch": on touch
     * devices only, with an `overscan` of 0.25 unless it's set
     */
    scrollWithPage?: boolean | 'touch';
    overscan?: number;
}
export declare const GlobalCanvas: ({ children, onError, ...props }: IGlobalCanvas) => React.JSX.Element;
export {};
