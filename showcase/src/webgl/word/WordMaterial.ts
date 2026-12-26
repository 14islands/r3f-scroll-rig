import { Color, ShaderMaterial, Vector2, type Texture } from 'three'
import { palette } from '../../canvas/stage'

const vertexShader = /* glsl */ `
  attribute vec4 aX; // left, right at the bottom of the slab, then at its top
  attribute vec4 aZ;
  attribute vec3 aY; // bottom, top (em), middle (0..1)

  uniform float uTurn;     // 0 reads the first word, 1 the second
  uniform float uSweep;    // how much later the last slice turns than the first
  uniform float uSpin;     // extra rotation of the whole letter, radians
  uniform float uTilt;     // towards the viewer, radians
  uniform float uDepth;    // 0 squashes resting slices flat, 1 keeps their depth
  uniform float uBack;     // away from the viewer, em
  uniform float uPrint;    // 0 nothing, 1 every slice in place
  uniform float uExplode;
  uniform float uShift;    // from the letter's place in the first word to its place in the second, em
  uniform float uIndex;    // position in the word, 0..1
  uniform float uHeight;
  uniform vec2 uPointer;   // relative to the letter, em
  uniform float uPoke;

  varying vec3 vNormal;
  varying vec3 vFace;
  varying vec2 vPlace;     // em, relative to the letter's own center
  varying float vHot;
  varying float vMoving;
  varying float vEdge;

  float ease(float t) { return t * t * t * (t * (t * 6.0 - 15.0) + 10.0); }
  float outExpo(float t) { return t >= 1.0 ? 1.0 : 1.0 - pow(2.0, -10.0 * t); }

  void main() {
    vec3 k = position + 0.5;
    float level = aY.z;

    // the slab, a box whose sides lean with the outline
    float x = mix(mix(aX.x, aX.y, k.x), mix(aX.z, aX.w, k.x), k.y);
    float z = mix(mix(aZ.x, aZ.y, k.z), mix(aZ.z, aZ.w, k.z), k.y);
    float y = mix(aY.x, aY.y, k.y);
    float h = aY.y - aY.x;
    vec3 n = normal;
    if (abs(n.x) > 0.5) {
      float lean = n.x > 0.0 ? aX.w - aX.y : aX.z - aX.x;
      n = normalize(vec3(n.x * h, -n.x * lean, 0.0));
    } else if (abs(n.z) > 0.5) {
      float lean = n.z > 0.0 ? aZ.w - aZ.y : aZ.z - aZ.x;
      n = normalize(vec3(0.0, -n.z * lean, n.z * h));
    }
    vFace = abs(normal);

    // the turn travels through the word and up each letter
    float order = uIndex * 0.45 + (1.0 - level) * 0.55;
    float t = ease(clamp(uTurn * (1.0 + uSweep) - order * uSweep, 0.0, 1.0));

    // slices near the pointer swing out
    float poke = uPoke * exp(-pow((level * uHeight - uPointer.y) / 0.11, 2.0)) * exp(-pow(uPointer.x / 0.42, 2.0));
    float moving = smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.88, 1.0, t));
    moving = max(moving, max(clamp(poke * 1.5, 0.0, 1.0), uDepth));
    vMoving = moving;

    // taken apart, the slices fan out around the axis of the letter
    float fan = uExplode * (level - 0.5);
    float angle = t * 1.5707963 + uSpin + poke * 0.8 + fan * 2.6;
    float c = cos(angle), s = sin(angle);
    vec3 p = vec3(x * c + z * s, y, -x * s + z * c);
    n = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c);

    vPlace = vec2(p.x + t * uShift, y);
    p.x += t * uShift;
    p.y += fan * 1.5;

    // printing: slices land from above, the last one still glowing
    float land = clamp((uPrint * 1.12 - level) / 0.12, 0.0, 1.0);
    p.y += (1.0 - outExpo(land)) * 0.5;
    vHot = land > 0.0 ? 1.0 - smoothstep(0.35, 1.0, land) : 0.0;

    // lean the letter around the middle of its height, then flatten what's at rest
    float mid = uHeight * 0.5;
    float ct = cos(uTilt), st = sin(uTilt);
    p.y -= mid;
    p = vec3(p.x, p.y * ct - p.z * st, p.y * st + p.z * ct);
    n = vec3(n.x, n.y * ct - n.z * st, n.y * st + n.z * ct);
    p.y += mid;
    p.z *= moving;
    p.z -= uBack;

    vNormal = n;
    vEdge = k.y;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    if (land <= 0.0) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  }
`

const fragmentShader = /* glsl */ `
  uniform vec3 uFront;
  uniform vec3 uSide;
  uniform vec3 uCap;
  uniform vec3 uHotColor;
  uniform float uOpacity;
  uniform sampler2D uMap;
  uniform float uMapMix;
  uniform vec4 uMapRect; // the word in em: left, bottom, width, height; vPlace is relative to the letter
  uniform float uLetter; // the letter's center in the word, em
  uniform float uMapAspect;

  varying vec3 vNormal;
  varying vec3 vFace;
  varying vec2 vPlace;
  varying float vHot;
  varying float vMoving;
  varying float vEdge;

  void main() {
    vec3 side = uSide;
    if (uMapMix > 0.0) {
      vec2 uv = (vec2(vPlace.x + uLetter, vPlace.y) - uMapRect.xy) / uMapRect.zw;
      float ratio = uMapRect.z / uMapRect.w;
      vec2 fit = ratio > uMapAspect ? vec2(1.0, uMapAspect / ratio) : vec2(ratio / uMapAspect, 1.0);
      side = mix(side, texture2D(uMap, (uv - 0.5) * fit + 0.5).rgb, uMapMix);
    }
    // one flat tone per side, like ink on card
    vec3 col = vFace.z > 0.5 ? uFront : vFace.x > 0.5 ? side : uCap;

    // light only where a slice has depth: at rest the word is as flat as the type under it
    vec3 n = normalize(vNormal);
    float light = 0.62 + 0.5 * max(dot(n, normalize(vec3(-0.35, 0.55, 0.75))), 0.0);
    col *= mix(1.0, light, vMoving);
    // the joint between two slabs
    float joint = smoothstep(0.0, 0.22, vEdge);
    col *= mix(1.0, mix(0.84, 1.0, joint), vMoving * step(vFace.y, 0.5));

    col = mix(col, uHotColor, vHot);
    gl_FragColor = vec4(col, uOpacity);
    #include <colorspace_fragment>
  }
`

const uniforms = () => ({
  uTurn: { value: 0 },
  uSweep: { value: 1.1 },
  uSpin: { value: 0 },
  uTilt: { value: 0 },
  uDepth: { value: 0 },
  uBack: { value: 0 },
  uPrint: { value: 1 },
  uExplode: { value: 0 },
  uPoke: { value: 0 },
  uFront: { value: new Color().copy(palette.ink) },
  uSide: { value: new Color().copy(palette.accent) },
  uCap: { value: new Color('#2c2a28') },
  uHotColor: { value: new Color().copy(palette.accent) },
  uOpacity: { value: 1 },
  uMap: { value: null as Texture | null },
  uMapMix: { value: 0 },
  uMapAspect: { value: 1 },
})
export type WordUniforms = ReturnType<typeof uniforms>

/** Uniforms shared by the letters of one word */
export const wordUniforms = uniforms

/** One letter: shares the word's uniforms, adds its own place in it */
export class LetterMaterial extends ShaderMaterial {
  constructor(shared: WordUniforms) {
    // in the transparent pass, after the photos it stands in front of
    super({ vertexShader, fragmentShader, transparent: true })
    this.uniforms = {
      ...shared,
      uShift: { value: 0 },
      uIndex: { value: 0 },
      uHeight: { value: 0.73 },
      uLetter: { value: 0 },
      uPointer: { value: new Vector2(9, 9) },
      uMapRect: { value: [0, 0, 1, 1] },
    }
  }
}
