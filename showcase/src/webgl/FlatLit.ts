import { Color, ShaderMaterial, type ColorRepresentation } from 'three'

/**
 * One material that goes from print to object: at uDepth 0 a single flat colour, at 1 lit from the upper left.
 * A flat sphere is a circle, so a CSS circle can turn into one without a visible change.
 */
export class FlatLitMaterial extends ShaderMaterial {
  constructor(color: ColorRepresentation) {
    super({
      transparent: true,
      uniforms: { uColor: { value: new Color(color) }, uDepth: { value: 0 }, uOpacity: { value: 1 } },
      vertexShader: /* glsl */ `
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          vec4 view = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalMatrix * normal;
          vView = -view.xyz;
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uDepth;
        uniform float uOpacity;
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          vec3 n = normalize(vNormal);
          vec3 l = normalize(vec3(-0.5, 0.75, 0.65));
          float diffuse = max(dot(n, l), 0.0);
          float bounce = 0.5 - 0.5 * n.y;
          float shine = pow(max(dot(n, normalize(l + normalize(vView))), 0.0), 40.0);
          vec3 lit = uColor * (0.24 + diffuse * 0.95 + bounce * 0.1) + shine * 0.22;
          gl_FragColor = vec4(mix(uColor, lit, uDepth), uOpacity);
          #include <colorspace_fragment>
        }`,
    })
  }
}
