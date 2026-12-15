// What stands on the way down: the liner, the walls of the trench, the floor with its
// inhabitants, a plastic bag and the ghost of Everest. Lit by the submersible's lamp.

import * as THREE from 'three';
import { wreckParts, wallGeometry, floorGeometry, bagGeometry, mountainWireframe, floorHeight } from './geometry.js';
import { noiseTexture, COMMON, shared } from './shared.js';
import { yOf, pathAt } from './data.js';

const rand = (n) => Math.random() * n;

// the submersible hangs this far above the floor when it reaches the bottom
export const BOTTOM_CLEARANCE = 14;

export function createLandmarks() {
  const group = new THREE.Group();
  const bottom = yOf(10994);
  const floorY = bottom - BOTTOM_CLEARANCE;

  // ---- the floor of the Challenger Deep ----
  const silt = noiseTexture(256, 5, 9);
  silt.repeat.set(80, 80);
  const floor = new THREE.Mesh(floorGeometry(), new THREE.MeshStandardMaterial({ color: 0x7a7668, roughness: 1, map: silt }));
  floor.position.y = floorY;
  group.add(floor);

  // ---- the walls: narrow at the bottom, opening upwards ----
  const rock = noiseTexture(256, 6, 3);
  rock.repeat.set(16, 14);
  const wallMaterial = new THREE.MeshStandardMaterial({ color: 0x7a6858, roughness: 1, map: rock });
  const walls = [1, -1].map((side) => {
    const wall = new THREE.Mesh(wallGeometry({ side }), wallMaterial);
    wall.position.y = floorY;
    group.add(wall);
    return wall;
  });

  // ---- life on the floor: sea pigs (holothurians) and amphipods ----
  const [cx, cz] = pathAt(10994);
  const pigs = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0xc9848e, roughness: 0.7, emissive: new THREE.Color(0.1, 0.02, 0.03) }),
    170,
  );
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (let i = 0; i < 170; i++) {
    const x = cx + (Math.random() - 0.5) * 96;
    const z = cz - 12 + (Math.random() - 0.5) * 120;
    const s = 0.35 + rand(0.4);
    q.setFromEuler(new THREE.Euler(0, rand(Math.PI * 2), 0));
    m.compose(new THREE.Vector3(x, floorY + floorHeight(x, z) + 0.2 * s, z), q, new THREE.Vector3(s, s * 0.48, s * 0.62));
    pigs.setMatrixAt(i, m);
  }
  group.add(pigs);

  const count = 360;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    positions.set([cx + (Math.random() - 0.5) * 70, floorY + rand(9), cz - 14 + (Math.random() - 0.5) * 70], i * 3);
    seeds.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
  }
  const amphipodGeometry = new THREE.BufferGeometry();
  amphipodGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  amphipodGeometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
  const amphipods = new THREE.Points(amphipodGeometry, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: shared(),
    vertexShader: COMMON + /* glsl */ `
      attribute vec4 aSeed;
      varying float vLight;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float t = uTime * (0.6 + aSeed.x);
        // nervous darting: three incommensurate sines
        p += vec3(sin(t * 7.1 + aSeed.y * 40.0) * 0.9, sin(t * 5.3 + aSeed.z * 30.0) * 0.45, cos(t * 6.7 + aSeed.w * 20.0) * 0.9) * 0.9;
        vec3 toP = p - cameraPosition;
        float dist = length(toP);
        vLight = lampCone(p) * 10.0 + dot(uAmbientColor, vec3(0.333)) * 0.6;
        vAlpha = 1.0 - fogFactor(dist);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(uPixelRatio * 150.0 / dist, 1.0, 7.0);
      }`,
    fragmentShader: COMMON + /* glsl */ `
      varying float vLight;
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float r = length(c) * 2.0;
        if (r > 1.0) discard;
        float alpha = smoothstep(1.0, 0.2, r) * vAlpha * clamp(vLight, 0.0, 0.8);
        gl_FragColor = vec4(vec3(1.0, 0.93, 0.8) * alpha, alpha);
      }`,
  }));
  amphipods.frustumCulled = false;
  group.add(amphipods);

  // ---- a plastic bag on the floor ----
  const bag = new THREE.Mesh(bagGeometry(), new THREE.MeshPhysicalMaterial({
    color: 0xe9f1f3, roughness: 0.3, metalness: 0, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false,
  }));
  const bagX = cx + 3, bagZ = cz - 34;
  const bagY = () => floorY + floorHeight(bagX, bagZ) + 0.9;
  bag.position.set(bagX, bagY(), bagZ);
  bag.rotation.set(-0.35, 0.5, 0.25);
  group.add(bag);

  // ---- the Titanic: the bow comes at the viewer from the lower right, the hull
  // leaves into the darkness up and to the left ----
  const wreck = wreckParts();
  const [wx, wz] = pathAt(3800);
  const nose = new THREE.Vector3(0, 0, 1);
  if (window.innerWidth < window.innerHeight * 0.8) {
    // a narrow screen: the hull lies across the view, from the lower right up to the left
    wreck.position.set(wx + 4, yOf(3800) - 6, wz - 30);
    wreck.quaternion.setFromUnitVectors(nose, new THREE.Vector3(0.9, -0.3, 0.3).normalize());
  } else {
    wreck.position.set(wx + 11, yOf(3800) - 2, wz - 46);
    wreck.quaternion.setFromUnitVectors(nose, new THREE.Vector3(0.325, -0.362, 0.868).normalize());
  }
  wreck.rotateZ(0.35); // rolled to one side
  wreck.scale.setScalar(1.1);
  group.add(wreck);

  // ---- Everest, tip down: a wireframe ghost rising from this depth ----
  const mountain = new THREE.LineSegments(
    mountainWireframe(),
    new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      uniforms: shared({ uShow: { value: 0 } }),
      vertexShader: COMMON + /* glsl */ `
        attribute float aHeight;
        varying float vHeight;
        varying vec3 vWorld;
        void main() {
          vHeight = aHeight;
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorld = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: COMMON + /* glsl */ `
        uniform float uShow;
        varying float vHeight;
        varying vec3 vWorld;
        void main() {
          float a = pow(vHeight, 1.4) * 0.8 * uShow * (1.0 - fogFactor(distance(vWorld, cameraPosition)));
          gl_FragColor = vec4(vec3(0.3, 1.05, 1.0) * a, a);
        }`,
    }),
  );
  const [mx, mz] = pathAt(8848);
  mountain.position.set(mx + 6, yOf(8848) - 13, mz - 26);
  group.add(mountain);

  return {
    group,
    update(time, depth, cameraY) {
      const near = (y, range) => Math.abs(cameraY - y) < range;
      floor.visible = near(floorY, 260);
      pigs.visible = amphipods.visible = near(floorY, 150);
      bag.visible = near(floorY, 110);
      bag.rotation.z = 0.25 + Math.sin(time * 0.6) * 0.05;
      bag.position.y = bagY() + Math.sin(time * 0.8) * 0.08;
      wreck.visible = near(yOf(3800), 120);
      mountain.visible = near(yOf(8848), 190);
      mountain.material.uniforms.uShow.value = Math.min(1, Math.max(0, (depth - 8300) / 300)) * Math.min(1, Math.max(0, (9500 - depth) / 400));
      walls.forEach((wall) => { wall.visible = cameraY < yOf(5200); });
    },
  };
}
