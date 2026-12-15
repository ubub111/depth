// Post-processing: light scattering from the surface, bloom, and the final "water" look.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const QUAD_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

// Light in the water. Bright parts of the frame are smeared towards the Sun — shafts of
// light — and the lamp adds the glow of its own backscatter in the middle of the view.
const GodRaysShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSun: { value: new THREE.Vector2(0.5, 0.95) },
    uStrength: { value: 0 },
    uAspect: { value: 1 },
    uTime: { value: 0 },
    uLamp: { value: new THREE.Vector2(0.5, 0.45) },
    uLampOn: { value: 0 },
  },
  vertexShader: QUAD_VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uSun;
    uniform float uStrength;
    uniform float uAspect;
    uniform float uTime;
    uniform vec2 uLamp;
    uniform float uLampOn;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec3 base = texture2D(tDiffuse, vUv).rgb;
      float lampDist = length((vUv - uLamp) * vec2(uAspect, 1.0) * 2.9);
      float lamp = pow(smoothstep(1.0, 0.0, lampDist), 2.0) * uLampOn;
      vec3 scatter = vec3(1.0, 0.92, 0.78) * lamp * 0.06;
      if (uStrength < 0.001) { gl_FragColor = vec4(base + scatter, 1.0); return; }
      vec2 delta = (uSun - vUv) / 30.0 * (0.8 + 0.4 * hash(vUv * 512.0 + uTime));
      vec2 coord = vUv;
      vec3 acc = vec3(0.0);
      float decay = 1.0, weight = 0.0;
      for (int i = 0; i < 30; i++) {
        coord += delta;
        acc += max(texture2D(tDiffuse, coord).rgb - vec3(0.5), 0.0) * decay;
        weight += decay;
        decay *= 0.95;
      }
      float dist = length((vUv - uSun) * vec2(uAspect, 1.0));
      float falloff = clamp(1.0 - dist * 0.9, 0.0, 1.0);
      gl_FragColor = vec4(base + acc / weight * falloff * falloff * uStrength * 2.4 + scatter, 1.0);
    }`,
};

// The last pass: refraction wobble, lens colour fringing, tonemap, vignette, grain.
const FinalShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uWobble: { value: 0.003 },
    uGrain: { value: 0.02 },
    uCA: { value: 0.0012 },
    uVignette: { value: 0.55 },
    uExposure: { value: 1 },
  },
  vertexShader: QUAD_VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uWobble;
    uniform float uGrain;
    uniform float uCA;
    uniform float uVignette;
    uniform float uExposure;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float vnoise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
    void main() {
      vec2 uv = vUv;
      vec2 n = vec2(
        vnoise(uv * vec2(9.0, 6.0) + vec2(uTime * 0.33, uTime * 0.21)),
        vnoise(uv * vec2(7.0, 11.0) + vec2(-uTime * 0.27, uTime * 0.3))) - 0.5;
      uv += n * uWobble;
      vec2 d = uv - 0.5;
      vec2 ca = d * dot(d, d) * uCA;
      vec3 c = vec3(texture2D(tDiffuse, uv + ca).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - ca).b);
      c = aces(c * uExposure);
      c *= 1.0 - uVignette * dot(d, d) * 1.25;
      float lum = dot(c, vec3(0.299, 0.587, 0.114));
      c += (hash(gl_FragCoord.xy + fract(uTime) * 517.0) - 0.5) * uGrain * (1.0 - 0.75 * lum);
      gl_FragColor = vec4(srgb(c), 1.0);
    }`,
};

export function createPost(renderer, scene, camera, { width, height, samples = 0 }) {
  const target = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, samples });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const rays = new ShaderPass(GodRaysShader);
  const bloom = new UnrealBloomPass(new THREE.Vector2(width, height), 0.85, 0.6, 0.8);
  const final = new ShaderPass(FinalShader);
  composer.addPass(rays);
  composer.addPass(bloom);
  composer.addPass(final);

  return {
    composer,
    setSize(w, h, ratio = 1) {
      composer.setPixelRatio(ratio);
      composer.setSize(w, h);
      rays.uniforms.uAspect.value = w / h;
    },
    render({ time, sun, sunStrength, lamp, lampOn, wobble, grain, exposure }) {
      rays.uniforms.uSun.value.copy(sun);
      rays.uniforms.uStrength.value = sunStrength;
      rays.uniforms.uTime.value = time;
      rays.uniforms.uLamp.value.copy(lamp);
      rays.uniforms.uLampOn.value = lampOn;
      final.uniforms.uTime.value = time;
      final.uniforms.uWobble.value = wobble;
      final.uniforms.uGrain.value = grain;
      final.uniforms.uExposure.value = exposure;
      composer.render();
    },
  };
}
