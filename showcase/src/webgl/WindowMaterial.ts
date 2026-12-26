import { Color, NoBlending, ShaderMaterial, Vector2, Vector3, type Texture } from 'three'
import { palette } from '../canvas/stage'

/**
 * An opening in a thick wall with a landscape far behind it, on a single plane.
 *
 * For each pixel the shader follows the ray from the eye through the plane. If it meets one of the four inner sides
 * before the thickness of the wall ends, that side is drawn. If not, it flies on to the landscape, which is so far away
 * that only the direction of the ray counts. All openings look out on the same view, and it stands still while they move.
 *
 * With `uHole` the landscape is a hole in the canvas instead, and what's behind the canvas shows. It writes the final
 * color and alpha itself (no blending): only the page background is ever behind an opening.
 */
export class WindowMaterial extends ShaderMaterial {
  constructor() {
    super({
      uniforms: {
        uMap: { value: null as Texture | null },
        uImage: { value: 1.5 }, // width / height of the photo
        uSize: { value: new Vector2(1, 1) }, // of the opening, world units
        uView: { value: new Vector2(1, 1) }, // of the viewport, world units
        uWall: { value: 1 }, // thickness
        uEye: { value: new Vector3() }, // camera, moved a little by the pointer
        uLook: { value: new Vector2() }, // how far the pointer turns the view
        uOpen: { value: 0 }, // 0 shutters closed, 1 open
        uPaper: { value: new Color().copy(palette.paper) },
        uOpacity: { value: 1 },
        uHole: { value: 0 },
        uBackground: { value: new Color().copy(palette.paper) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vLocal;
        varying vec3 vWorld;
        uniform vec2 uSize;
        void main() {
          vLocal = position.xy * uSize;
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorld = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform float uImage;
        uniform vec2 uSize;
        uniform vec2 uView;
        uniform float uWall;
        uniform vec3 uEye;
        uniform vec2 uLook;
        uniform float uOpen;
        uniform vec3 uPaper;
        uniform float uOpacity;
        uniform float uHole;
        uniform vec3 uBackground;
        varying vec2 vLocal;
        varying vec3 vWorld;

        void main() {
          vec3 d = vWorld - uEye;
          vec2 side = sign(d.xy) * uSize * 0.5;
          vec2 t = (side - vLocal) / d.xy;        // distance along the ray to the inner sides
          float back = -uWall / d.z;              // and to the end of the wall
          float hit = min(t.x, t.y);

          // the landscape, at infinity: placed by where the pixel is on screen
          vec2 screen = vWorld.xy / uView + 0.5 + uLook;
          float ratio = uView.x / uView.y;
          vec2 fit = ratio > uImage ? vec2(1.0, uImage / ratio) : vec2(ratio / uImage, 1.0);
          vec3 col = texture2D(uMap, (screen - 0.5) * fit * 0.94 + 0.5).rgb;

          bool wall = hit < back;
          if (wall) {
            float depth = hit / back; // 0 at the face of the wall, 1 at its far edge
            bool vertical = t.x < t.y;
            // light falls in from outside, on the sill and one reveal
            float tone = vertical ? (d.x > 0.0 ? 0.93 : 0.7) : (d.y > 0.0 ? 0.56 : 1.0);
            col = uPaper * tone * mix(0.86, 1.0, depth);
            // where two sides meet
            float corner = abs(t.x - t.y) / back;
            col *= mix(0.9, 1.0, smoothstep(0.0, 0.18, corner));
          }

          // opens from the sill up
          float shut = step(uOpen * 1.001, vLocal.y / uSize.y + 0.5);
          if (shut > 0.5) discard;
          if (uHole > 0.5 && !wall) {
            // premultiplied. The power makes it linear again after the sRGB conversion at the end of the post processing
            gl_FragColor = vec4(uBackground * pow(1.0 - uOpacity, 2.2), 1.0 - uOpacity);
          } else {
            gl_FragColor = vec4(mix(uBackground, col, uOpacity), 1.0);
          }
          #include <colorspace_fragment>
        }`,
      transparent: true,
      blending: NoBlending,
      depthWrite: false,
    })
  }
}
