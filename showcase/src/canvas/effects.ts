// Custom postprocessing effects (pmndrs/postprocessing).
// They run on the whole GlobalCanvas: the rig renders with `globalRender={false}` and <EffectComposer> takes over.
import { Effect, EffectAttribute } from 'postprocessing'
import { Color, Uniform } from 'three'
import { palette } from './stage'

const common = /* glsl */ `
  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * .1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  float luma(vec3 linear) {
    // perceptual lightness of a linear color
    return pow(dot(linear, vec3(0.2126, 0.7152, 0.0722)), 1.0 / 2.2);
  }
`

/**
 * Finish: the look of the whole site.
 * - a lens that breathes with scroll velocity (barrel distortion, stronger towards the edges)
 * - chromatic split along the scroll axis, also from velocity
 * - film grain, re-seeded on every rendered frame (it freezes when frameloop="demand" goes idle)
 *
 * Samples the input at offset UVs, so it's a convolution effect: it gets its own pass when it can't merge.
 * Alpha follows the lens, and there's no grain on holes in the canvas (see WindowMaterial).
 */
export class FinishEffect extends Effect {
  constructor() {
    super(
      'FinishEffect',
      /* glsl */ `
      uniform float uVelocity;
      uniform float uGrain;
      uniform float uLens;
      uniform float uSplit;
      ${common}
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec2 c = uv - 0.5;
        float r2 = dot(c, c);
        float v = uVelocity;
        vec2 duv = 0.5 + c * (1.0 - abs(v) * uLens * r2);
        float shift = v * uSplit * (0.25 + r2 * 2.5);
        vec3 col;
        col.r = texture2D(inputBuffer, duv + vec2(0.0, shift)).r;
        vec4 center = texture2D(inputBuffer, duv);
        col.g = center.g;
        col.b = texture2D(inputBuffer, duv - vec2(0.0, shift)).b;
        float n = hash12(gl_FragCoord.xy + fract(time) * 1731.0) - 0.5;
        float l = luma(col);
        // grain is strongest in the midtones, quiet in deep shadows
        col += n * uGrain * (0.18 + l * 0.82) * (1.0 - l * 0.55) * center.a;
        outputColor = vec4(max(col, 0.0), center.a);
      }`,
      {
        attributes: EffectAttribute.CONVOLUTION,
        uniforms: new Map<string, Uniform>([
          ['uVelocity', new Uniform(0)],
          ['uGrain', new Uniform(0.05)],
          ['uLens', new Uniform(0.22)],
          ['uSplit', new Uniform(0.004)],
        ]),
      }
    )
  }
}

/**
 * Curtain: the WebGL half of a page transition. Twelve columns, one per grid column, rise from the bottom
 * in a stagger and cover the old page (progress 0 → 1), then keep rising to reveal the new one (1 → 2).
 * The color is the background of the page being revealed, so a theme change happens behind the curtain.
 */
export class CurtainEffect extends Effect {
  constructor() {
    super(
      'CurtainEffect',
      /* glsl */ `
      uniform float uProgress;
      uniform float uColumns;
      uniform vec3 uColor;
      uniform vec3 uLine;
      float ease(float t) { return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) / 2.0; }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        if (uProgress <= 0.0 || uProgress >= 2.0) { outputColor = inputColor; return; }
        float column = floor(uv.x * uColumns);
        float stagger = column / max(uColumns - 1.0, 1.0) * 0.36;
        float a = ease(clamp((clamp(uProgress, 0.0, 1.0) - stagger) / 0.64, 0.0, 1.0));
        float b = ease(clamp((clamp(uProgress - 1.0, 0.0, 1.0) - stagger) / 0.64, 0.0, 1.0));
        float covered = step(b, uv.y) * step(uv.y, a);
        // a hairline rides the leading edge of each column
        float px = 1.0 / resolution.y;
        float edge = uProgress < 1.0 ? a : b;
        float line = (1.0 - step(1.25 * px, abs(uv.y - edge))) * step(0.002, edge) * step(edge, 0.998);
        vec3 col = mix(inputColor.rgb, uColor, covered);
        col = mix(col, uLine, line);
        outputColor = vec4(col, max(inputColor.a, max(covered, line)));
      }`,
      {
        uniforms: new Map<string, Uniform>([
          ['uProgress', new Uniform(0)],
          ['uColumns', new Uniform(12)],
          ['uColor', new Uniform(new Color().copy(palette.paper))],
          ['uLine', new Uniform(new Color().copy(palette.accent))],
        ]),
      }
    )
  }
}

/**
 * Print: the effects demo on the Rendering chapter. Prints the canvas in the two-color palette.
 * mode 1 halftone, 2 ordered dither, 3 mosaic.
 */
export class PrintEffect extends Effect {
  constructor() {
    super(
      'PrintEffect',
      /* glsl */ `
      uniform int uMode;
      uniform float uAmount;
      uniform vec3 uInk;
      uniform vec3 uPaper;
      ${common}
      float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
      float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
      float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }
      vec3 sampleAt(vec2 fragCoord) { return texture2D(inputBuffer, fragCoord / resolution).rgb; }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 col = inputColor.rgb;
        vec2 p = gl_FragCoord.xy;
        if (uMode == 1) {
          float cell = mix(5.0, 18.0, uAmount);
          float s = sin(0.5236), c = cos(0.5236);
          mat2 rot = mat2(c, -s, s, c);
          vec2 g = rot * p / cell;
          vec2 center = transpose(rot) * ((floor(g) + 0.5) * cell);
          float l = luma(sampleAt(center));
          float radius = sqrt(1.0 - l) * 0.66;
          float d = length(fract(g) - 0.5);
          float aa = 1.2 / cell;
          float ink = 1.0 - smoothstep(radius - aa, radius + aa, d);
          col = mix(uPaper, uInk, ink);
        } else if (uMode == 2) {
          float size = floor(mix(1.0, 4.0, uAmount));
          vec2 cellP = floor(p / size);
          float l = luma(sampleAt(cellP * size + size * 0.5));
          col = l > bayer8(cellP) ? uPaper : uInk;
        } else if (uMode == 3) {
          float size = floor(mix(6.0, 42.0, uAmount));
          vec2 cellP = floor(p / size);
          col = sampleAt(cellP * size + size * 0.5);
          vec2 f = fract(p / size) * size;
          float grid = step(f.x, 1.0) + step(f.y, 1.0);
          col = mix(col, col * 0.86, clamp(grid, 0.0, 1.0));
        }
        outputColor = vec4(col, inputColor.a);
      }`,
      {
        attributes: EffectAttribute.CONVOLUTION,
        uniforms: new Map<string, Uniform>([
          ['uMode', new Uniform(1)],
          ['uAmount', new Uniform(0.5)],
          ['uInk', new Uniform(new Color().copy(palette.ink))],
          ['uPaper', new Uniform(new Color().copy(palette.paper))],
        ]),
      }
    )
  }
}
