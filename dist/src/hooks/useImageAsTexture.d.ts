import { RefObject } from 'react';
import { Texture } from 'three';
declare function useImageAsTexture(imgRef: RefObject<HTMLImageElement>, { initTexture, premultiplyAlpha, }?: {
    initTexture?: boolean;
    premultiplyAlpha?: PremultiplyAlpha;
}): Texture<unknown, import("three").TextureEventMap>;
export { useImageAsTexture };
