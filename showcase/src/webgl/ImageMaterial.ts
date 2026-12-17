import { Color, ShaderMaterial, Texture, Vector2 } from 'three'
import { palette } from '../canvas/stage'

/**
 * The one image material used across the showcase. Every effect is a uniform, so a page can show what a
 * setting does by animating it. Inputs come from the rig:
 *
 *   uProgress  scrollState.progress   0 entering at the bottom, 1 leaving at the top (inner parallax)
 *   uReveal    animated once when the tracker reports inViewport, or bound to scrollState.visibility
 *   uVelocity  useScrollbar().scroll.velocity, damped (see canvas/motion.ts)
 *   uPlane     the `scale` the ScrollScene passes down: the size of the DOM element in world units
 */
export type ImageUniforms = {
  uMap: { value: Texture | null }
  uImage: { value: Vector2 }
  uPlane: { value: Vector2 }
  uProgress: { value: number }
  uParallax: { value: number }
  uZoom: { value: number }
  uReveal: { value: number }
  uRevealMode: { value: number } // 0 blinds, 1 noise dissolve
  uSlats: { value: number }
  uVelocity: { value: number }
  uBend: { value: number }
  uSplit: { value: number }
  uGrade: { value: number }
  uInk: { value: Color }
  uPaper: { value: Color }
  uHover: { value: number }
  uMouse: { value: Vector2 }
  uRipple: { value: number }
  uTime: { value: number }
  uOpacity: { value: number }
}

const vertexShader = /* glsl */ `
  uniform float uVelocity;
  uniform float uBend;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 clip = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
    // The canvas bends like one sheet of paper: the middle of the screen lags behind the edges.
    // Done in clip space so neighbouring planes bend as one surface.
    vec2 ndc = clip.xy / clip.w;
    clip.y -= (1.0 - ndc.x * ndc.x) * uVelocity * uBend * clip.w;
    gl_Position = clip;
  }
`

const fragmentShader = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec2 uImage;
  uniform vec2 uPlane;
  uniform float uProgress;
  uniform float uParallax;
  uniform float uZoom;
  uniform float uReveal;
  uniform float uRevealMode;
  uniform float uSlats;
  uniform float uVelocity;
  uniform float uSplit;
  uniform float uGrade;
  uniform vec3 uInk;
  uniform vec3 uPaper;
  uniform float uHover;
  uniform vec2 uMouse;
  uniform float uRipple;
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1) * 0.3 + noise(p * 4.3) * 0.15; }
  float easeOut(float t) { return 1.0 - pow(1.0 - clamp(t, 0.0, 1.0), 3.0); }

  // object-fit: cover
  vec2 cover(vec2 uv, vec2 plane, vec2 image) {
    float rp = plane.x / plane.y;
    float ri = image.x / image.y;
    vec2 s = rp < ri ? vec2(rp / ri, 1.0) : vec2(1.0, ri / rp);
    return (uv - 0.5) * s + 0.5;
  }

  void main() {
    vec2 uv = vUv;
    float aspect = uPlane.x / uPlane.y;

    // --- reveal mask
    float mask;
    if (uRevealMode < 0.5) {
      // blinds: horizontal slats open from their top edge, staggered top to bottom
      float fromTop = 1.0 - uv.y;
      float slat = floor(fromTop * uSlats);
      float local = fract(fromTop * uSlats);
      float t = easeOut(uReveal * 1.7 - slat / uSlats * 0.7);
      mask = step(local, t) * step(0.0001, t);
    } else {
      // dissolve: fbm threshold with a hairline edge
      float n = fbm(vec2(uv.x * aspect, uv.y) * 5.0);
      float edge = uReveal * 1.25 - 0.12;
      mask = smoothstep(edge, edge - 0.02, n);
    }

    // --- image coordinates: cover fit, zoom, inner parallax
    float settle = 1.0 - easeOut(uReveal);
    vec2 tuv = cover(uv, uPlane, uImage);
    tuv = (tuv - 0.5) / (1.0 + uZoom + uParallax + settle * 0.18) + 0.5;
    tuv.y += (uProgress - 0.5) * uParallax;

    // --- pointer ripple: rings travelling out from the cursor
    vec2 toMouse = (uv - uMouse) * vec2(aspect, 1.0);
    float dist = length(toMouse);
    float ring = sin(dist * 42.0 - uTime * 5.0) * exp(-dist * 6.5);
    tuv += normalize(toMouse + 1e-5) * ring * 0.009 * uHover * uRipple;
    // and a soft lens that magnifies under the cursor
    tuv -= toMouse / vec2(aspect, 1.0) * exp(-dist * dist * 22.0) * 0.06 * uHover * uRipple;

    // --- chromatic split on scroll velocity
    float split = uVelocity * uSplit;
    vec3 col;
    col.r = texture2D(uMap, tuv + vec2(0.0, split)).r;
    col.g = texture2D(uMap, tuv).g;
    col.b = texture2D(uMap, tuv - vec2(0.0, split)).b;

    // --- grade: a two-color print in the site palette
    float l = pow(dot(col, vec3(0.2126, 0.7152, 0.0722)), 1.0 / 2.2);
    vec3 duo = mix(uInk, uPaper, smoothstep(0.03, 0.97, l));
    col = mix(col, duo, uGrade);

    gl_FragColor = vec4(col, uOpacity * mask);
    #include <colorspace_fragment>
  }
`

export class ImageMaterial extends ShaderMaterial {
  declare uniforms: ImageUniforms

  constructor() {
    super({
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uMap: { value: null },
        uImage: { value: new Vector2(1, 1) },
        uPlane: { value: new Vector2(1, 1) },
        uProgress: { value: 0.5 },
        uParallax: { value: 0.12 },
        uZoom: { value: 0 },
        uReveal: { value: 0 },
        uRevealMode: { value: 0 },
        uSlats: { value: 6 },
        uVelocity: { value: 0 },
        uBend: { value: 0.035 },
        uSplit: { value: 0.006 },
        uGrade: { value: 0 },
        uInk: { value: new Color().copy(palette.ink) },
        uPaper: { value: new Color().copy(palette.paper) },
        uHover: { value: 0 },
        uMouse: { value: new Vector2(0.5, 0.5) },
        uRipple: { value: 0 },
        uTime: { value: 0 },
        uOpacity: { value: 1 },
      } satisfies ImageUniforms,
    })
  }
}
