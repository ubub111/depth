// The inhabitants: fish schools, lanternfish, jellies with their "alarm" light,
// a siphonophore, anglerfish and a sperm whale. All of it is procedural.

import * as THREE from 'three';
import { COMMON, shared } from './shared.js';
import { fishGeometry, jellyGeometry, whaleGeometry } from './geometry.js';
import { yOf, pathAt } from './data.js';

const TAU = Math.PI * 2;
const rand = (n) => Math.random() * n;

const FISH_VERTEX = COMMON + /* glsl */ `
  attribute vec4 aOrbit;
  attribute vec3 aDrift;
  attribute float aPhase;
  attribute float aScale;
  uniform vec3 uCenter;
  uniform vec3 uCenterVel;
  uniform float uWobble;
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying vec3 vLocal;
  varying float vPhase;
  void main() {
    float th = aOrbit.w * uTime + aPhase;
    vec3 o = vec3(aOrbit.x * cos(th), aOrbit.y * sin(th * 1.6 + aPhase * 0.7), aOrbit.z * sin(th));
    vec3 ov = aOrbit.w * vec3(-aOrbit.x * sin(th), aOrbit.y * 1.6 * cos(th * 1.6 + aPhase * 0.7), aOrbit.z * cos(th));
    vec3 world = uCenter + aDrift + o;
    vec3 fwd = normalize(uCenterVel + ov * 0.45);
    vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));
    vec3 up = cross(fwd, right);
    vec3 p = position;
    p.x += sin(p.z * 4.2 - uTime * 8.0 + aPhase) * uWobble * (0.5 - p.z);
    p *= aScale;
    vec3 wp = world + right * p.x + up * p.y + fwd * p.z;
    vWorld = wp;
    vNormal = normalize(right * normal.x + up * normal.y + fwd * normal.z);
    vLocal = position;
    vPhase = aPhase;
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  }`;

const FISH_FRAGMENT = COMMON + /* glsl */ `
  uniform vec3 uColorTop;
  uniform vec3 uColorBelly;
  uniform vec3 uGlow;
  uniform float uSilvery;
  uniform float uPhotophores;
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying vec3 vLocal;
  varying float vPhase;
  void main() {
    vec3 N = normalize(vNormal);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(cameraPosition - vWorld);
    vec3 albedo = mix(uColorBelly, uColorTop, smoothstep(-0.05, 0.08, vLocal.y));
    float sun = max(dot(N, uSunDir), 0.0);
    vec3 col = albedo * uAmbientColor * (0.55 + 0.6 * sun) + albedo * diveLight(vWorld, N);
    vec3 H = normalize(uSunDir + V);
    col += uSilvery * pow(max(dot(N, H), 0.0), 70.0) * uAmbientColor * 3.0;
    // photophores: rows of light dots along the lower flank
    vec2 f = abs(fract(vec2(vLocal.z * 26.0, vLocal.y * 30.0)) - 0.5);
    float dots = smoothstep(0.2, 0.08, max(f.x, f.y)) * smoothstep(0.06, -0.04, vLocal.y) * step(abs(vLocal.z), 0.4);
    col += uGlow * uPhotophores * uBiolum * (dots * (0.55 + 0.15 * sin(uTime * 2.0 + vPhase)) + 0.02) * (1.0 + 5.0 * pingAt(vWorld));
    gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
  }`;

const loopPath = (centre, rx, rz, speed, phase) => (t) => new THREE.Vector3(
  centre.x + rx * Math.sin(speed * t + phase),
  centre.y + 1.2 * Math.sin(speed * 0.63 * t + phase),
  centre.z + rz * Math.cos(speed * t + phase),
);

class School {
  constructor({ count, size, centre, loop, colors, wobble = 0.07, photophores = 0, spread = [4.5, 1.5, 3.2] }) {
    const geometry = new THREE.InstancedBufferGeometry();
    const base = fishGeometry();
    geometry.setIndex(base.getIndex());
    geometry.setAttribute('position', base.getAttribute('position'));
    geometry.setAttribute('normal', base.getAttribute('normal'));
    const orbit = new Float32Array(count * 4);
    const drift = new Float32Array(count * 3);
    const phase = new Float32Array(count);
    const scale = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const r = 1.2 + rand(2.4);
      orbit.set([r * 1.4, r * 0.5, r, 0.45 + rand(0.6)], i * 4);
      drift.set([(Math.random() - 0.5) * 2 * spread[0], (Math.random() - 0.5) * 2 * spread[1], (Math.random() - 0.5) * 2 * spread[2]], i * 3);
      phase[i] = rand(TAU);
      scale[i] = size * (0.8 + rand(0.45));
    }
    geometry.setAttribute('aOrbit', new THREE.InstancedBufferAttribute(orbit, 4));
    geometry.setAttribute('aDrift', new THREE.InstancedBufferAttribute(drift, 3));
    geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
    geometry.setAttribute('aScale', new THREE.InstancedBufferAttribute(scale, 1));
    geometry.instanceCount = count;
    this.path = loopPath(centre, loop[0], loop[1], loop[2], loop[3]);
    this.material = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: shared({
        uCenter: { value: new THREE.Vector3() },
        uCenterVel: { value: new THREE.Vector3(1, 0, 0) },
        uColorTop: { value: new THREE.Color(...colors.top) },
        uColorBelly: { value: new THREE.Color(...colors.belly) },
        uGlow: { value: new THREE.Color(...(colors.glow || [0.3, 1, 1])) },
        uSilvery: { value: colors.silvery ?? 1 },
        uPhotophores: { value: photophores },
        uWobble: { value: wobble },
      }),
      vertexShader: FISH_VERTEX,
      fragmentShader: FISH_FRAGMENT,
    });
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;
    this.centre = centre;
    this.update(0);
  }

  update(time) {
    const c = this.path(time);
    const c2 = this.path(time + 0.05);
    this.material.uniforms.uCenter.value.copy(c);
    this.material.uniforms.uCenterVel.value.subVectors(c2, c).divideScalar(0.05);
    // draw only while the camera is near this depth
    this.mesh.visible = Math.abs(this.cameraDepthY - c.y) < 150;
  }

  setCameraY(y) {
    this.cameraDepthY = y;
  }
}

class Jelly {
  constructor({ radius, rate, phase, tint }) {
    this.group = new THREE.Group();
    this.rate = rate;
    this.phase = phase;
    const bellUniforms = shared({ uPhase: { value: phase }, uRate: { value: rate }, uTint: { value: new THREE.Color(...tint) }, uGlow: { value: new THREE.Color(0.3, 0.9, 1.0) } });
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: bellUniforms,
      vertexShader: COMMON + /* glsl */ `
        uniform float uPhase;
        uniform float uRate;
        varying vec3 vWorld;
        varying vec3 vNormal;
        varying vec3 vLocal;
        void main() {
          vec3 p = position;
          float t = uTime * uRate + uPhase;
          float flare = 0.5 + 0.5 * sin(t);
          float rim = smoothstep(0.15, 1.0, length(p.xz));
          p.xz *= 1.0 + 0.17 * flare * rim;
          p.y *= 1.0 - 0.14 * flare * rim;
          p.y += 0.2 * sin(t - 0.8) * rim;
          vec4 w = modelMatrix * vec4(p, 1.0);
          vWorld = w.xyz;
          vLocal = position;
          vNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: COMMON + /* glsl */ `
        uniform vec3 uTint;
        uniform vec3 uGlow;
        uniform float uPhase;
        varying vec3 vWorld;
        varying vec3 vNormal;
        varying vec3 vLocal;
        void main() {
          vec3 N = normalize(vNormal);
          vec3 V = normalize(cameraPosition - vWorld);
          float fres = pow(1.0 - abs(dot(N, V)), 2.0);
          float rim = smoothstep(0.3, 1.0, length(vLocal.xz));
          vec3 col = uTint * (0.3 + 0.9 * fres) * (0.5 + 0.5 * rim) * (uAmbientColor * 2.2 + lampCone(vWorld) * 2.2 + 0.01);
          // the alarm display: a ring of blue light running around the rim
          float a = atan(vLocal.z, vLocal.x) / 6.28318 + 0.5;
          float w = fract(a - uTime * 0.2 + uPhase);
          float flash = smoothstep(0.0, 0.05, w) * (1.0 - smoothstep(0.1, 0.3, w));
          col += uGlow * (flash * rim * rim * 2.4 + fres * 0.16 + 0.04 * rim) * uBiolum * (1.0 + 4.0 * pingAt(vWorld) + pointerWake(vWorld) * 2.0);
          gl_FragColor = vec4(col * (1.0 - fogFactor(distance(vWorld, cameraPosition))), 1.0);
        }`,
    });
    const bell = new THREE.Mesh(jellyGeometry(), this.material);
    bell.scale.setScalar(radius);
    this.group.add(bell);

    // tentacles: thin swaying lines hanging from the rim
    const arms = 14, segments = 18, length = radius * 6.5;
    const positions = [], along = [], angle = [];
    for (let k = 0; k < arms; k++) {
      const a = (k / arms) * TAU;
      for (let j = 0; j < segments; j++) {
        for (const s of [j / segments, (j + 1) / segments]) {
          const r = radius * (0.92 + s * 0.25);
          positions.push(Math.cos(a) * r, -s * length, Math.sin(a) * r);
          along.push(s);
          angle.push(k / arms);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('aT', new THREE.Float32BufferAttribute(along, 1));
    geometry.setAttribute('aAngle', new THREE.Float32BufferAttribute(angle, 1));
    const tentacleMaterial = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      uniforms: shared({ uTint: { value: new THREE.Color(...tint) }, uGlow: bellUniforms.uGlow, uPhase: bellUniforms.uPhase }),
      vertexShader: COMMON + /* glsl */ `
        attribute float aT;
        attribute float aAngle;
        varying float vT;
        varying vec3 vWorld;
        void main() {
          vec3 p = position;
          p.x += sin(uTime * 1.1 + aAngle * 6.28 + aT * 4.0) * 1.1 * aT;
          p.z += cos(uTime * 0.9 + aAngle * 9.0 + aT * 3.0) * 1.1 * aT;
          vec4 w = modelMatrix * vec4(p, 1.0);
          vWorld = w.xyz;
          vT = aT;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: COMMON + /* glsl */ `
        uniform vec3 uTint;
        uniform vec3 uGlow;
        varying float vT;
        varying vec3 vWorld;
        void main() {
          vec3 col = uTint * 0.5 * (1.0 - vT) + uGlow * 0.22 * pow(1.0 - vT, 3.0) * uBiolum * (0.6 + 0.4 * sin(uTime * 2.0 + vT * 12.0));
          gl_FragColor = vec4(col * (1.0 - fogFactor(distance(vWorld, cameraPosition))), 1.0);
        }`,
    });
    this.group.add(new THREE.LineSegments(geometry, tentacleMaterial));
  }

  place(x, y, z) {
    this.group.position.set(x, y, z);
    this.base = new THREE.Vector3(x, y, z);
    return this;
  }

  update(time, cameraY) {
    const t = time * this.rate + this.phase;
    this.group.position.y = this.base.y + Math.sin(t * 0.5) * 1.1 + t * 0.12;
    this.group.position.x = this.base.x + Math.sin(t * 0.23) * 1.4;
    this.group.rotation.set(0.12 * Math.sin(t * 0.4), t * 0.05, 0.1 * Math.cos(t * 0.31));
    this.group.visible = Math.abs(cameraY - this.base.y) < 70;
  }
}

class Siphonophore {
  constructor({ from, to, beads = 240 }) {
    const geometry = new THREE.SphereGeometry(1, 8, 6);
    const s = new Float32Array(beads);
    const matrices = [];
    const matrix = new THREE.Matrix4();
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), p = new THREE.Vector3();
    for (let i = 0; i < beads; i++) {
      const u = i / (beads - 1);
      s[i] = u;
      const ang = u * TAU * 11;
      p.lerpVectors(a, b, u);
      p.x += Math.cos(ang) * 1.0;
      p.z += Math.sin(ang) * 1.0;
      const size = 0.07 + 0.06 * Math.pow(0.5 + 0.5 * Math.sin(u * 60), 2);
      matrix.makeScale(size, size, size).setPosition(p);
      matrices.push(matrix.clone());
    }
    this.mesh = new THREE.InstancedMesh(geometry, new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      uniforms: shared({ uGlow: { value: new THREE.Color(0.35, 0.95, 1.0) } }),
      vertexShader: COMMON + /* glsl */ `
        attribute float aS;
        varying float vS;
        varying vec3 vWorld;
        varying vec3 vNormal;
        void main() {
          vS = aS;
          vec3 centre = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          centre.x += sin(uTime * 0.6 + aS * 9.0) * 0.9;
          centre.y += cos(uTime * 0.45 + aS * 7.0) * 0.6;
          float size = length(instanceMatrix[0].xyz) * (1.0 + 0.5 * max(0.0, sin(uTime * 1.4 - aS * 24.0)));
          vec3 wp = centre + position * size;
          vWorld = wp;
          vNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }`,
      fragmentShader: COMMON + /* glsl */ `
        uniform vec3 uGlow;
        varying float vS;
        varying vec3 vWorld;
        varying vec3 vNormal;
        void main() {
          vec3 N = normalize(vNormal);
          vec3 V = normalize(cameraPosition - vWorld);
          float fres = pow(1.0 - abs(dot(N, V)), 2.0);
          float pulse = 0.5 + 0.5 * sin(uTime * 1.4 - vS * 24.0);
          vec3 col = uGlow * (0.1 + 0.62 * pulse * pulse) + vec3(0.5, 0.9, 1.0) * fres * 0.3;
          col *= uBiolum * (1.0 + 3.0 * pingAt(vWorld)) * (1.0 - fogFactor(distance(vWorld, cameraPosition)));
          gl_FragColor = vec4(col, 1.0);
        }`,
    }), beads);
    matrices.forEach((m, i) => this.mesh.setMatrixAt(i, m));
    geometry.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 1));
    this.mesh.frustumCulled = false;
    this.centre = a.clone().add(b).multiplyScalar(0.5);
  }

  update(cameraY) {
    this.mesh.visible = Math.abs(cameraY - this.centre.y) < 70;
  }
}

class Angler {
  constructor({ scale = 1 }) {
    this.group = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: 0x2a3140, roughness: 0.5, metalness: 0.2 });
    const body = new THREE.Mesh(fishGeometry({ length: 1.5, height: 0.62, width: 0.5, fin: 0.12 }), skin);
    const position = body.geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      const z = position.getZ(i);
      const bulge = 1 + 0.55 * THREE.MathUtils.smoothstep(z, -0.1, 0.45);
      position.setX(i, position.getX(i) * bulge);
      position.setY(i, position.getY(i) * bulge);
    }
    body.geometry.computeVertexNormals();
    this.group.add(body);
    this.jaw = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 12), skin);
    this.jaw.scale.set(1.25, 0.32, 1.0);
    this.jaw.position.set(0, -0.36, 0.42);
    this.group.add(this.jaw);
    // teeth
    const teeth = new THREE.InstancedMesh(new THREE.ConeGeometry(0.016, 0.15, 5), new THREE.MeshStandardMaterial({ color: 0xd8dde0, roughness: 0.4 }), 36);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (let i = 0; i < 36; i++) {
      const upper = i < 18;
      const t = (i % 18) / 17;
      const x = Math.cos(Math.PI * (0.12 + t * 0.76)) * 0.42;
      const z = 0.52 + Math.sin(Math.PI * (0.12 + t * 0.76)) * 0.2;
      q.setFromEuler(new THREE.Euler(upper ? Math.PI : 0, 0, 0));
      m.compose(new THREE.Vector3(x * 1.2, upper ? -0.2 : -0.5, z), q, new THREE.Vector3(1, 1, 1));
      teeth.setMatrixAt(i, m);
    }
    this.group.add(teeth);
    // the illicium: a rod with a glowing bulb
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.42, 0.5), new THREE.Vector3(0, 1.1, 0.75), new THREE.Vector3(0, 1.45, 1.15), new THREE.Vector3(0, 1.2, 1.5),
    ]);
    this.group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.014, 5), skin));
    this.esca = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 3.2, 2.8) }));
    this.esca.position.set(0, 1.2, 1.5);
    this.group.add(this.esca);
    this.group.scale.setScalar(scale);
  }

  place(x, y, z) {
    this.group.position.set(x, y, z);
    this.base = new THREE.Vector3(x, y, z);
    return this;
  }

  update(time, cameraY) {
    const t = time * 0.25;
    this.group.position.set(this.base.x + Math.sin(t) * 0.5, this.base.y + Math.sin(t * 0.7) * 0.3, this.base.z + Math.cos(t * 0.8) * 0.4);
    this.group.rotation.set(0.05 * Math.sin(t), Math.PI * 0.5 + Math.sin(t) * 0.5, 0.12 * Math.sin(t * 0.6));
    this.jaw.rotation.x = 0.08 + 0.07 * Math.sin(time * 0.9);
    this.esca.position.y = 1.2 + Math.sin(time * 1.3) * 0.08;
    this.group.visible = Math.abs(cameraY - this.base.y) < 40;
  }
}

export function createCreatures() {
  const group = new THREE.Group();
  const schools = [
    // sunlit water: silvery sardines and mackerel
    new School({ count: 260, size: 0.22, centre: new THREE.Vector3(0, yOf(38), -15), loop: [13, 9, 0.11, 0], colors: { top: [0.07, 0.19, 0.3], belly: [0.74, 0.86, 0.92] } }),
    new School({ count: 220, size: 0.2, centre: new THREE.Vector3(3, yOf(92), -13), loop: [10, 8, 0.13, 2], colors: { top: [0.1, 0.22, 0.24], belly: [0.8, 0.86, 0.84] } }),
    new School({ count: 110, size: 0.42, centre: new THREE.Vector3(-2, yOf(160), -17), loop: [14, 10, 0.1, 4], colors: { top: [0.05, 0.14, 0.2], belly: [0.7, 0.8, 0.84] }, spread: [5.5, 1.8, 4] }),
    // twilight: lanternfish with rows of photophores
    new School({ count: 190, size: 0.2, centre: new THREE.Vector3(1, yOf(520), -14), loop: [9, 7, 0.12, 1], colors: { top: [0.012, 0.02, 0.035], belly: [0.1, 0.12, 0.16], glow: [0.3, 1.0, 1.0], silvery: 0.2 }, photophores: 1 }),
    new School({ count: 190, size: 0.18, centre: new THREE.Vector3(-1, yOf(880), -13), loop: [8, 6, 0.14, 3], colors: { top: [0.012, 0.02, 0.035], belly: [0.1, 0.12, 0.16], glow: [0.45, 1.0, 0.9], silvery: 0.2 }, photophores: 1 }),
  ];
  schools.forEach((s) => group.add(s.mesh));

  const jellies = [
    new Jelly({ radius: 1.5, rate: 1.1, phase: 0.0, tint: [0.6, 0.1, 0.14] }).place(5, yOf(430), -12),
    new Jelly({ radius: 1.1, rate: 1.4, phase: 2.1, tint: [0.6, 0.12, 0.16] }).place(-6.5, yOf(500), -14),
    new Jelly({ radius: 1.9, rate: 0.9, phase: 4.0, tint: [0.5, 0.1, 0.16] }).place(1.5, yOf(560), -18),
    new Jelly({ radius: 1.2, rate: 1.3, phase: 1.2, tint: [0.55, 0.12, 0.12] }).place(8, yOf(640), -15),
    new Jelly({ radius: 2.3, rate: 0.8, phase: 5.1, tint: [0.6, 0.1, 0.2] }).place(-3, yOf(760), -20),
    new Jelly({ radius: 1.0, rate: 1.5, phase: 3.3, tint: [0.5, 0.14, 0.12] }).place(-9, yOf(940), -13),
  ];
  jellies.forEach((j) => group.add(j.group));

  const [sx, sz] = pathAt(700);
  const siphonophore = new Siphonophore({ from: [sx - 11, yOf(690) - 9, sz - 24], to: [sx + 13, yOf(715) + 9, sz - 11] });
  group.add(siphonophore.mesh);

  const [ax, az] = pathAt(1600);
  const [bx, bz] = pathAt(1800);
  const anglers = [
    new Angler({ scale: 1.6 }).place(ax + 3, yOf(1600) - 2, az - 12),
    new Angler({ scale: 1.0 }).place(ax - 6, yOf(1620) + 1.5, az - 17),
    new Angler({ scale: 1.2 }).place(bx + 5, yOf(1800) - 1, bz - 15),
  ];
  anglers.forEach((a) => group.add(a.group));

  const whale = whaleGeometry();
  whale.name = 'whale';
  whale.scale.setScalar(1.25);
  whale.rotation.y = Math.PI / 2;
  group.add(whale);
  whale.traverse((part) => { part.frustumCulled = false; });
  const whaleState = { active: false, start: 0, entered: 0 };

  return {
    group,
    whaleState,
    update(time, depth, camera, cameraY = camera.y) {
      schools.forEach((s) => { s.setCameraY(cameraY); s.update(time); });
      jellies.forEach((j) => j.update(time, cameraY));
      siphonophore.update(cameraY);
      anglers.forEach((a) => a.update(time, cameraY));
      // the whale crosses once per visit: from the left darkness into the lamp and away
      const inRange = depth > 870 && depth < 1260;
      if (inRange && !whaleState.active) {
        whaleState.active = true;
        whaleState.start = time;
        whaleState.entered = depth;
      }
      if (!inRange && whaleState.active && time - whaleState.start > 2) whaleState.active = false;
      // 18 seconds from the left darkness to the right one, slowest in the middle —
      // exactly where the lamp is
      const k = whaleState.active ? Math.min(1, (time - whaleState.start) / 18) : 0;
      const x = k > 0 ? 48 * (k - 0.5 - 0.75 * Math.sin(k * TAU) / TAU) : -24;
      whale.position.set(camera.x + x, yOf(1040) - 5 + Math.sin(k * 9) * 1.6 - k * 3, camera.z - 30);
      whale.rotation.z = 0.14 * Math.sin(k * 7);
      whale.rotation.x = 0.05 * Math.sin(k * 5);
      whale.visible = whaleState.active && k < 1.05;
      whaleState.justEntered = whaleState.active && time - whaleState.start < 0.05 && time > 0.1;
    },
  };
}
