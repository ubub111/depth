// Procedural geometry: fish, whale, jelly, the wreck's parts, the trench and the floor.
// Nothing is loaded from a file; every vertex is generated here.

import * as THREE from 'three';
import { makeNoise, noiseTexture } from './shared.js';

// A fish along +Z with the snout at +0.5·length. Fins are flat triangles.
export function fishGeometry({ length = 1, height = 0.3, width = 0.14, fin = 0.26 } = {}) {
  const R = 16, A = 12;
  const positions = [], indices = [];
  const profile = (t) => {
    const w = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 0.8);
    const snout = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.82) / 0.18), 2)));
    return w * snout;
  };
  for (let i = 0; i <= R; i++) {
    const t = i / R;
    const w = profile(t);
    for (let j = 0; j <= A; j++) {
      const a = (j / A) * Math.PI * 2;
      const belly = Math.sin(a) < 0 ? 1.25 : 1.0;
      positions.push(Math.cos(a) * width * w, Math.sin(a) * height * w * belly, (t - 0.5) * length);
    }
  }
  for (let i = 0; i < R; i++) {
    for (let j = 0; j < A; j++) {
      const a = i * (A + 1) + j, b = a + A + 1;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  // fins: a forked tail, a dorsal and an anal fin
  const base = positions.length / 3;
  const tail = -0.5 * length;
  const top = height * profile(0.6);
  positions.push(
    0, 0, tail, 0, height * 1.5 * (fin / 0.26), tail - length * fin, 0, 0, tail - length * fin * 0.45,   // upper lobe
    0, 0, tail, 0, 0, tail - length * fin * 0.45, 0, -height * 1.4 * (fin / 0.26), tail - length * fin, // lower lobe
    0, top * 0.85, -length * 0.08, 0, top + height * 0.75, length * 0.04, 0, top * 0.85, length * 0.16,  // dorsal
  );
  for (let k = 0; k < 3; k++) indices.push(base + k * 3, base + k * 3 + 1, base + k * 3 + 2, base + k * 3, base + k * 3 + 2, base + k * 3 + 1);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// A sperm whale along +Z, about 10 units long: blunt boxy head, tapered tail, flukes and flippers.
export function whaleGeometry() {
  const geometry = new THREE.SphereGeometry(1, 56, 36);
  const position = geometry.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    const t = (v.z + 1) / 2;                 // 0 tail .. 1 nose
    const taper = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.55)), 0.55);
    const nose = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.9) / 0.1), 2)));
    let z = (t - 0.36) * 9.2;
    let x = v.x * taper * nose * 1.55;
    let y = v.y * taper * nose * 1.25;
    // the head is a blunt block
    const head = THREE.MathUtils.smoothstep(t, 0.66, 0.8);
    z = THREE.MathUtils.lerp(z, Math.min(z, 3.5 + Math.sqrt(Math.max(0, 1 - (v.x * v.x + v.y * v.y))) * 0.9), head);
    x = THREE.MathUtils.clamp(x * (1 + head * 0.1), -1.62, 1.62) * (1 - head * 0.0);
    y = THREE.MathUtils.lerp(y, THREE.MathUtils.clamp(y, -0.95, 0.78) + (v.y > 0 ? 0.25 : 0), head * 0.5);
    position.setXYZ(i, x, y, z);
  }
  geometry.computeVertexNormals();
  const group = new THREE.Group();
  // mottled skin: a tiled noise map over a grey body
  const skin = noiseTexture(128, 7, 4);
  skin.repeat.set(2, 1);
  const material = new THREE.MeshStandardMaterial({ color: 0x8a939d, map: skin, roughness: 0.85, metalness: 0.05, emissive: new THREE.Color(0, 0.016, 0.027) });
  group.add(new THREE.Mesh(geometry, material));
  const fluke = new THREE.Shape();
  fluke.moveTo(0, 0);
  fluke.quadraticCurveTo(-1.7, -0.2, -2.5, 0.9);
  fluke.quadraticCurveTo(-1.2, 0.25, 0, 0.55);
  fluke.quadraticCurveTo(1.2, 0.25, 2.5, 0.9);
  fluke.quadraticCurveTo(1.7, -0.2, 0, 0);
  const flukes = new THREE.Mesh(new THREE.ShapeGeometry(fluke, 10), material);
  flukes.rotation.x = -Math.PI / 2;
  flukes.position.set(0, 0.1, -4.75);
  group.add(flukes);
  const flipper = new THREE.Shape();
  flipper.moveTo(0, 0);
  flipper.quadraticCurveTo(0.5, -0.5, 1.9, -0.35);
  flipper.quadraticCurveTo(0.9, 0.25, 0, 0.45);
  for (const side of [-1, 1]) {
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(flipper, 8), material);
    mesh.rotation.set(-Math.PI / 2, 0, side > 0 ? -0.5 : Math.PI + 0.5);
    mesh.position.set(side * 1.45, -0.55, 1.5);
    group.add(mesh);
  }
  return group;
}

// A bell: a flattened dome with a rim.
export function jellyGeometry() {
  const geometry = new THREE.SphereGeometry(1, 40, 14, 0, Math.PI * 2, 0, Math.PI * 0.6);
  geometry.scale(1, 0.74, 1);
  geometry.computeVertexNormals();
  return geometry;
}

// A crumpled plastic bag: a plane pushed in and out by noise.
export function bagGeometry() {
  const { fbm } = makeNoise(7);
  const geometry = new THREE.PlaneGeometry(2.6, 2.0, 18, 14);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i);
    position.setZ(i, (fbm(x * 1.7 + 5, y * 1.7 + 9, 0, 4) - 0.5) * 1.5 + Math.sin(x * 3.1) * 0.12);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// The bow section of a four-funnel liner, about 44 units long, built from boxes and cylinders.
export function wreckParts() {
  const group = new THREE.Group();
  // rust and silt: the liner has lain in the dark for more than a century
  const hullMaterial = new THREE.MeshStandardMaterial({ color: 0x4a3c30, roughness: 0.95, metalness: 0.2 });
  const deckMaterial = new THREE.MeshStandardMaterial({ color: 0x7d766a, roughness: 0.96 });
  const funnelMaterial = new THREE.MeshStandardMaterial({ color: 0x8a7350, roughness: 0.94 });
  const sootMaterial = new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: 1 });

  // deck plan: pointed bow, rounded stern
  const plan = new THREE.Shape();
  plan.moveTo(-2.6, -22);
  plan.lineTo(-2.6, 12);
  plan.quadraticCurveTo(-2.5, 19, 0, 24.5);
  plan.quadraticCurveTo(2.5, 19, 2.6, 12);
  plan.lineTo(2.6, -22);
  plan.absarc(0, -22, 2.6, 0, Math.PI, true);
  const hullGeometry = new THREE.ExtrudeGeometry(plan, { depth: 6.4, bevelEnabled: false });
  hullGeometry.rotateX(-Math.PI / 2);
  hullGeometry.translate(0, -6.4, 0);
  group.add(new THREE.Mesh(hullGeometry, hullMaterial));

  // deckhouses and the funnels
  const deck = (w, h, d, x, y, z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), deckMaterial);
    mesh.position.set(x, y, z);
    group.add(mesh);
  };
  deck(3.6, 1.4, 20, 0, 0.7, 2);
  deck(2.6, 1.2, 10, 0, 2.0, 4);
  deck(1.4, 1.6, 3.2, 0, 1.5, 20.5);
  for (const z of [10.5, 6, 1.5, -3]) {
    const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.15, 5.6, 16), funnelMaterial);
    funnel.scale.x = 0.72;
    funnel.position.set(0, 4.0, z);
    funnel.rotation.x = -0.14;
    group.add(funnel);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.08, 1.2, 16), sootMaterial);
    top.scale.x = 0.72;
    top.position.set(0, 6.9, z + 0.42);
    top.rotation.x = -0.14;
    group.add(top);
  }
  for (const z of [23.4, -9]) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 12, 6), sootMaterial);
    mast.position.set(0, 6, z);
    group.add(mast);
  }
  return group;
}

// A wall of the trench: a plane pushed in and out by layered noise, leaning outwards with height.
export function wallGeometry({ side = 1, top = 0, height = 210, width = 260, narrow = 30, wide = 110 } = {}) {
  const { fbm } = makeNoise(side > 0 ? 3 : 11);
  const geometry = new THREE.PlaneGeometry(width, height, 72, 160);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);          // along the wall
    const y = position.getY(i) + height / 2; // 0 at the floor .. height at the top
    const t = y / height;
    const offset = THREE.MathUtils.lerp(narrow, wide, Math.pow(t, 1.4));
    const rough = (fbm(x * 0.035, y * 0.045, 3.1, 5) - 0.5) * 26 + (fbm(x * 0.16, y * 0.2, 7.7, 3) - 0.5) * 6;
    position.setZ(i, -offset - rough * (0.35 + t * 0.9));
  }
  geometry.computeVertexNormals();
  geometry.rotateY(side > 0 ? -Math.PI / 2 : Math.PI / 2);
  return geometry;
}

// Height of the trench floor at (x, z).
const floorNoise = makeNoise(5).fbm;
export function floorHeight(x, z) {
  return floorNoise(x * 0.022, z * 0.022, 1.3, 4) * 5.2 - 1.6 + floorNoise(x * 0.2, z * 0.2, 4.2, 2) * 0.22;
}

export function floorGeometry(size = 700) {
  const geometry = new THREE.PlaneGeometry(size, size, 150, 150);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    position.setY(i, floorHeight(position.getX(i), position.getZ(i)));
  }
  geometry.computeVertexNormals();
  return geometry;
}

// A ghost of a mountain, tip down at this depth: the wireframe of Everest sunk in the trench.
export function mountainGeometry() {
  const { fbm } = makeNoise(21);
  const geometry = new THREE.ConeGeometry(95, 330, 36, 22, true);
  geometry.rotateX(Math.PI);
  geometry.translate(0, 165, 0); // the tip at y = 0, the base at y = 330
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const r = Math.hypot(x, z) || 1;
    const n = fbm(x * 0.05, z * 0.05, y * 0.02, 3) - 0.5;
    const ridge = 1 + n * 0.5 + Math.sin(Math.atan2(z, x) * 5) * 0.08;
    position.setXYZ(i, (x / r) * r * ridge, y + n * 9, (z / r) * r * ridge);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// A ghost of Everest, tip down at this depth: a wireframe of meridians and contour rings.
// The rings sit denser towards the tip — that is the part the submersible sees — and each
// vertex carries its height (1 at the tip, 0 at the base) so the lines can thin out upwards.
export function mountainWireframe({ height = 330, radius = 95, rings = 18, meridians = 28 } = {}) {
  const { noise } = makeNoise(21);
  const points = [], heights = [];
  const level = (j) => (j < 0 ? 0 : height * Math.pow((j + 1) / rings, 1.9));
  const flank = (h) => (h <= 0 ? 0 : radius * Math.pow(h / height, 0.78)); // concave, like a real peak
  const vertex = (i, j) => {
    const h = level(j);
    const a = (i / meridians) * Math.PI * 2;
    const ridge = 1 + 0.15 * Math.sin(a * 5 + 0.7) + 0.08 * Math.sin(a * 9 + 2.1) + (noise(Math.cos(a) * 2 + 4, h * 0.03, Math.sin(a) * 2) - 0.5) * 0.45;
    const r = flank(h) * ridge;
    return [Math.cos(a) * r, h + (noise(i * 0.7, j * 1.3, 5) - 0.5) * 3 * Math.min(1, h / 20), Math.sin(a) * r];
  };
  const segment = (a, b) => {
    points.push(...a, ...b);
    const h = 1 - (a[1] + b[1]) / (2 * height);
    heights.push(h, h);
  };
  for (let j = -1; j < rings; j++) {
    for (let i = 0; i < meridians; i++) {
      if (j >= 0) segment(vertex(i, j), vertex(i + 1, j)); // a contour ring
      if (j < rings - 1) segment(vertex(i, j), vertex(i, j + 1)); // a piece of a meridian
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('aHeight', new THREE.Float32BufferAttribute(heights, 1));
  return geometry;
}
