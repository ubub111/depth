// Uniforms shared by every custom shader, and the GLSL they all include:
// fog, the submersible's lamp, the sonar ping and the pointer's "wake".

import * as THREE from 'three';

export const U = {
  uTime: { value: 0 },
  uDepth: { value: 0 },
  uFogColor: { value: new THREE.Color(0.16, 0.62, 0.74) },
  uFogDensity: { value: 0.024 },
  uAmbientColor: { value: new THREE.Color(0.4, 0.9, 1.0) },
  uSunDir: { value: new THREE.Vector3(0.3, 0.82, -0.48).normalize() },
  uSunStrength: { value: 1 },
  uLightDir: { value: new THREE.Vector3(0, -0.25, -1).normalize() },
  uLightOn: { value: 0 },
  uBiolum: { value: 0 },
  uPing: { value: new THREE.Vector4(0, 0, 0, -1) }, // xyz = centre, w = seconds since the ping
  uPointerDir: { value: new THREE.Vector3(0, 0, -1) },
  uPointerOn: { value: 0 },
  uPixelRatio: { value: 1 },
};

export const shared = (extra = {}) => ({
  uTime: U.uTime,
  uDepth: U.uDepth,
  uFogColor: U.uFogColor,
  uFogDensity: U.uFogDensity,
  uAmbientColor: U.uAmbientColor,
  uSunDir: U.uSunDir,
  uSunStrength: U.uSunStrength,
  uLightDir: U.uLightDir,
  uLightOn: U.uLightOn,
  uBiolum: U.uBiolum,
  uPing: U.uPing,
  uPointerDir: U.uPointerDir,
  uPointerOn: U.uPointerOn,
  uPixelRatio: U.uPixelRatio,
  ...extra,
});

export const COMMON = /* glsl */ `
uniform float uTime;
uniform float uDepth;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uAmbientColor;
uniform vec3 uSunDir;
uniform float uSunStrength;
uniform vec3 uLightDir;
uniform float uLightOn;
uniform float uBiolum;
uniform vec4 uPing;
uniform vec3 uPointerDir;
uniform float uPointerOn;
uniform float uPixelRatio;

float fogFactor(float dist) {
  float f = uFogDensity * dist;
  return 1.0 - exp(-f * f);
}
vec3 applyFog(vec3 col, vec3 worldPos) {
  return mix(col, uFogColor, fogFactor(distance(worldPos, cameraPosition)));
}
// the submersible's lamp: a cone along uLightDir with distance falloff
float lampCone(vec3 worldPos) {
  vec3 toP = worldPos - cameraPosition;
  float dist = length(toP);
  return uLightOn * smoothstep(0.80, 0.965, dot(toP / dist, uLightDir)) / (1.0 + 0.006 * dist * dist);
}
vec3 diveLight(vec3 worldPos, vec3 N) {
  vec3 toP = worldPos - cameraPosition;
  return vec3(1.0, 0.96, 0.88) * lampCone(worldPos) * 7.0 * max(dot(N, -normalize(toP)), 0.0);
}
// 1 on the sphere of the sonar ping
float pingAt(vec3 worldPos) {
  if (uPing.w < 0.0) return 0.0;
  float r = distance(worldPos, uPing.xyz);
  float radius = uPing.w * 30.0;
  return exp(-pow((r - radius) / 3.2, 2.0)) * exp(-uPing.w * 0.3);
}
// how close a point lies to the ray under the pointer
float pointerWake(vec3 worldPos) {
  vec3 toP = worldPos - cameraPosition;
  float dist = length(toP);
  float rayDist = length(cross(toP / dist, uPointerDir)) * dist;
  return uPointerOn * smoothstep(6.5, 0.0, rayDist) / (1.0 + 0.02 * dist * dist);
}
float hash11(float n) { return fract(sin(n) * 43758.5453123); }
`;

// Cheap value noise in JavaScript, for geometry displacement and textures.
export function makeNoise(seed = 1) {
  const hash = (x, y, z = 0) => {
    const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 19.19) * 43758.5453;
    return s - Math.floor(s);
  };
  const noise = (x, y, z = 0) => {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    let fx = x - ix, fy = y - iy, fz = z - iz;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
    const mix = (a, b, t) => a + (b - a) * t;
    return mix(
      mix(mix(hash(ix, iy, iz), hash(ix + 1, iy, iz), fx), mix(hash(ix, iy + 1, iz), hash(ix + 1, iy + 1, iz), fx), fy),
      mix(mix(hash(ix, iy, iz + 1), hash(ix + 1, iy, iz + 1), fx), mix(hash(ix, iy + 1, iz + 1), hash(ix + 1, iy + 1, iz + 1), fx), fy),
      fz,
    );
  };
  const fbm = (x, y, z = 0, octaves = 4) => {
    let v = 0, a = 0.5;
    for (let i = 0; i < octaves; i++) {
      v += a * noise(x, y, z);
      x = x * 2.03 + 11.3; y = y * 2.03 + 7.1; z = z * 2.03 + 3.7;
      a *= 0.5;
    }
    return v;
  };
  return { noise, fbm, hash };
}

// A greyscale texture of layered noise, tiled.
export function noiseTexture(size = 256, scale = 4, seed = 1) {
  const { fbm } = makeNoise(seed);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // tileable: sample on a torus
      const a = (x / size) * Math.PI * 2, b = (y / size) * Math.PI * 2;
      const v = fbm((Math.cos(a) + 1) * scale, (Math.sin(a) + 1) * scale, (Math.cos(b) + Math.sin(b)) * scale * 0.5, 5);
      const g = Math.max(0, Math.min(255, Math.round((0.35 + v * 0.95) * 255)));
      const i = (y * size + x) * 4;
      image.data[i] = image.data[i + 1] = image.data[i + 2] = g;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = 4;
  return texture;
}
