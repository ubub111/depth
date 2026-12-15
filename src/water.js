// Water itself: the backdrop, the surface seen from below, sun shafts,
// marine snow, glowing plankton and bubbles.

import * as THREE from 'three';
import { COMMON, shared } from './shared.js';

const rand = (n) => Math.random() * n;

export function createDome() {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(440, 24, 12),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      uniforms: shared(),
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: COMMON + /* glsl */ `
        varying vec3 vDir;
        void main() {
          float up = vDir.y * 0.5 + 0.5;
          // equal to the fog at the horizon, darker below, brighter towards the surface
          float k = up < 0.5 ? mix(0.3, 1.0, smoothstep(0.0, 0.5, up)) : 1.0 + 1.6 * pow((up - 0.5) * 2.0, 1.5);
          vec3 col = uFogColor * k;
          float sun = pow(max(dot(vDir, uSunDir), 0.0), 4.0);
          col += vec3(0.32, 0.72, 0.82) * sun * uSunStrength * 1.25;
          gl_FragColor = vec4(col, 1.0);
        }`,
    }),
  );
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

export function createSurface() {
  const geometry = new THREE.PlaneGeometry(760, 760, 40, 40);
  geometry.rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: shared(),
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: COMMON + /* glsl */ `
      varying vec3 vWorld;
      float wave(vec2 p, float t) {
        return sin(p.x * 0.21 + t * 0.9) * 0.5 + sin(p.y * 0.17 - t * 0.7) * 0.45
             + sin((p.x + p.y) * 0.33 + t * 1.4) * 0.25 + sin((p.x * 0.7 - p.y * 0.9) * 0.61 - t * 1.1) * 0.12;
      }
      void main() {
        vec2 p = vWorld.xz;
        float e = 0.6;
        float h = wave(p, uTime);
        vec3 N = normalize(vec3(wave(p + vec2(e, 0.0), uTime) - h, -e * 2.6, wave(p + vec2(0.0, e), uTime) - h));
        vec3 V = normalize(vWorld - cameraPosition);
        if (dot(N, V) > 0.0) N = -N;
        // Snell's window: steep rays see the bright sky, flat ones mirror the dark water
        float steep = pow(clamp(abs(dot(N, V)), 0.0, 1.0), 3.0);
        vec3 col = mix(vec3(0.03, 0.4, 0.6) * 0.9, vec3(0.55, 0.95, 1.05) * 1.5, steep);
        vec3 R = reflect(V, N);
        float toSun = max(dot(R, uSunDir), 0.0);
        col += vec3(1.0, 0.98, 0.9) * (pow(toSun, 220.0) * 7.0 + pow(toSun, 14.0) * 0.45);
        col = applyFog(col * uSunStrength, vWorld);
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

export function createShafts(count = 18) {
  const geometry = new THREE.InstancedBufferGeometry();
  const plane = new THREE.PlaneGeometry(1, 1);
  geometry.index = plane.index;
  geometry.setAttribute('position', plane.getAttribute('position'));
  geometry.setAttribute('uv', plane.getAttribute('uv'));
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    seeds.set([(Math.random() - 0.5) * 90, (Math.random() - 0.5) * 70 - 8, 2.5 + Math.random() * 7, Math.random()], i * 4);
  }
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  geometry.instanceCount = count;
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    uniforms: shared({ uShaft: { value: 1 } }),
    vertexShader: COMMON + /* glsl */ `
      attribute vec4 aSeed;
      varying vec2 vUv;
      varying vec3 vWorld;
      varying float vSeed;
      void main() {
        vUv = uv;
        vSeed = aSeed.w;
        vec3 centre = vec3(aSeed.x, -44.0, aSeed.z);
        vec3 toCam = cameraPosition - centre;
        toCam.y = 0.0;
        toCam = normalize(toCam);
        vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toCam));
        vec3 along = normalize(vec3(uSunDir.x, uSunDir.y, uSunDir.z));
        vec3 world = centre + right * position.x * aSeed.z + along * position.y * 96.0;
        vWorld = world;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }`,
    fragmentShader: COMMON + /* glsl */ `
      uniform float uShaft;
      varying vec2 vUv;
      varying vec3 vWorld;
      varying float vSeed;
      void main() {
        float across = 1.0 - abs(vUv.x - 0.5) * 2.0;
        float along = smoothstep(0.0, 0.4, vUv.y) * smoothstep(1.0, 0.5, vUv.y);
        float flicker = 0.5 + 0.5 * sin(uTime * 0.6 + vUv.y * 5.0 + vSeed * 6.28);
        float fade = 1.0 - fogFactor(distance(vWorld, cameraPosition));
        vec3 col = vec3(0.5, 0.88, 1.0) * pow(across, 3.0) * along * flicker * uShaft * fade * 0.95;
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  mesh.frustumCulled = false;
  return { mesh, uniform: mesh.material.uniforms.uShaft };
}

// Marine snow and plankton share one shader; `mode` picks the blending.
function createParticles({ count, mode, box, size }) {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 4);
  const sizes = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions.set([box.x[0] + rand(box.x[1] - box.x[0]), box.y[0] + rand(box.y[1] - box.y[0]), box.z[0] + rand(box.z[1] - box.z[0])], i * 3);
    seeds.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
    sizes[i] = size[0] + Math.random() * (size[1] - size[0]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: mode === 1 ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: shared({ uMode: { value: mode } }),
    vertexShader: COMMON + /* glsl */ `
      attribute vec4 aSeed;
      attribute float aSize;
      varying float vLight;
      varying float vGlow;
      varying float vAlpha;
      varying float vSeed;
      void main() {
        vec3 p = position;
        float t = uTime;
        p.x += sin(t * 0.19 + aSeed.x * 6.28) * 1.2 + sin(t * 0.07 + aSeed.y * 9.0) * 2.0;
        p.z += cos(t * 0.16 + aSeed.y * 6.28) * 1.2;
        p.y += sin(t * 0.11 + aSeed.z * 6.28) * 0.8 - mod(t * (0.05 + aSeed.w * 0.05) + aSeed.x * 50.0, 50.0) + 25.0;
        vec3 toP = p - cameraPosition;
        float dist = length(toP);
        float cone = uLightOn * smoothstep(0.78, 0.965, dot(toP / dist, uLightDir)) / (1.0 + 0.012 * dist * dist);
        vLight = dot(uAmbientColor, vec3(0.333)) * 0.9 + cone * 9.0;
        float twinkle = pow(0.5 + 0.5 * sin(t * (0.8 + aSeed.x * 2.5) + aSeed.y * 40.0), 8.0);
        vGlow = uBiolum * twinkle * 1.6 + pointerWake(p) * (uBiolum * 2.5 + 0.6) + pingAt(p) * 1.4;
        vSeed = aSeed.z;
        vAlpha = 1.0 - fogFactor(dist);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(aSize * uPixelRatio * 130.0 / dist, 1.0, 11.0);
      }`,
    fragmentShader: COMMON + /* glsl */ `
      uniform float uMode;
      varying float vLight;
      varying float vGlow;
      varying float vAlpha;
      varying float vSeed;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float r = length(c) * 2.0;
        if (r > 1.0) discard;
        float soft = smoothstep(1.0, 0.25, r);
        vec3 glow = mix(vec3(0.25, 0.95, 1.0), vec3(0.6, 1.0, 0.75), vSeed) * vGlow;
        if (uMode > 0.5) {
          gl_FragColor = vec4(glow * soft * vAlpha, 1.0);
          return;
        }
        vec3 col = vec3(0.78, 0.9, 1.0) * vLight * 0.8 + glow * 0.5;
        float alpha = soft * vAlpha * clamp(max(vLight, vGlow * 0.6), 0.0, 1.0) * 0.6;
        gl_FragColor = vec4(col, alpha);
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

export function createBubbles(count = 150) {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 4);
  const sizes = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions.set([(Math.random() - 0.5) * 70, -16 + Math.random() * 0.01, -34 + rand(50)], i * 3);
    seeds.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
    sizes[i] = 2.2 + Math.random() * 4.5;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: shared(),
    vertexShader: COMMON + /* glsl */ `
      attribute vec4 aSeed;
      attribute float aSize;
      varying float vLight;
      varying float vSeed;
      varying float vAlpha;
      void main() {
        float speed = 1.6 + aSeed.y * 2.4;
        vec3 p = position;
        float travel = mod(uTime * speed + aSeed.x * 40.0, 16.0);
        p.y += travel;
        p.x += sin(uTime * (2.0 + aSeed.z * 2.0) + aSeed.w * 6.28) * 0.18 * travel * 0.3;
        float grow = 0.5 + travel / 16.0;
        vec3 toP = p - cameraPosition;
        float dist = length(toP);
        vLight = dot(uAmbientColor, vec3(0.333)) * 1.2 + uLightOn * smoothstep(0.78, 0.965, dot(toP / dist, uLightDir)) / (1.0 + 0.012 * dist * dist) * 4.0;
        vSeed = aSeed.z;
        vAlpha = 1.0 - fogFactor(dist);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(aSize * grow * uPixelRatio * 110.0 / dist, 1.0, 10.0);
      }`,
    fragmentShader: COMMON + /* glsl */ `
      varying float vLight;
      varying float vSeed;
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float r = length(c) * 2.0;
        if (r > 1.0) discard;
        float rim = smoothstep(1.0, 0.72, r) * (0.3 + 0.7 * smoothstep(0.16, 0.0, abs(r - 0.74)));
        float highlight = smoothstep(0.34, 0.0, length(c - vec2(-0.17, -0.17)));
        vec3 col = vec3(0.7, 0.95, 1.0) * (rim + highlight * 1.6) * vLight * vAlpha;
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  points.frustumCulled = false;
  return points;
}

export function createWater() {
  const group = new THREE.Group();
  const dome = createDome();
  const surface = createSurface();
  const shafts = createShafts();
  const snow = createParticles({ count: 9000, mode: 0, box: { x: [-55, 55], y: [-452, 6], z: [-62, 22] }, size: [0.5, 1.6] });
  const plankton = createParticles({ count: 5200, mode: 1, box: { x: [-45, 45], y: [-452, 6], z: [-52, 16] }, size: [0.7, 2.0] });
  const bubbles = createBubbles();
  group.add(surface, shafts.mesh, snow, plankton, bubbles);
  return {
    group,
    dome,
    update(depth, camera) {
      dome.position.copy(camera.position);
      const sun = Math.exp(-depth / 70);
      shafts.uniform.value = (1 - THREE.MathUtils.smoothstep(depth, 15, 250)) * 0.9;
      surface.visible = depth < 320;
      shafts.mesh.visible = depth < 260;
      bubbles.visible = depth < 120;
      surface.material.uniforms.uSunStrength.value = sun;
    },
  };
}
