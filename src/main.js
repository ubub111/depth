// ГЛУБИНА: the dive itself. Scroll becomes depth, and water, light, sound and
// every creature follow it.

import * as THREE from 'three';
import './styles.css';
import { SCROLL_SCREENS, MAX_DEPTH, depthAt, scrollOf, waterColor, biolumAt, yOf, pathAt } from './data.js';
import { U } from './shared.js';
import { createWater } from './water.js';
import { createCreatures } from './creatures.js';
import { createLandmarks } from './landmarks.js';
import { createPost } from './post.js';
import { Soundscape } from './audio.js';
import { createUI } from './ui.js';

const params = new URLSearchParams(location.search);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches || params.has('reduced');
document.documentElement.classList.toggle('reduced-motion', reducedMotion);
document.documentElement.style.setProperty('--screens', SCROLL_SCREENS);

// Debug: ?depth=3800 opens at that depth, ?fixed keeps it there whatever the scroll,
// ?dt=0.12 fixes the time step (for screenshots on a software renderer).
const debugDepth = params.has('depth') ? Math.max(0, Math.min(MAX_DEPTH, Number(params.get('depth')) || 0)) : null;
const frozen = params.has('fixed');
const cover = params.has('clean'); // ?clean: the water without the interface, for promo shots
document.documentElement.classList.toggle('is-cover', cover);
const fixedDt = Number(params.get('dt')) || 0;

const smooth01 = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
const gauss = (x, centre, sigma) => Math.exp(-(((x - centre) / sigma) ** 2));
const maxScroll = () => Math.max(1, document.documentElement.scrollHeight - window.innerHeight);

let scrollP = 0;
function readScroll() {
  scrollP = Math.min(1, Math.max(0, window.scrollY / maxScroll()));
}

// ---- sound: off until the visitor switches it on ----
const audio = new Soundscape();
const soundButton = document.getElementById('sound');
soundButton.addEventListener('click', async () => {
  if (audio.on) audio.disable();
  else await audio.enable();
  soundButton.setAttribute('aria-pressed', String(audio.on));
});

const ui = createUI({
  jump(p) {
    if (frozen) return;
    window.scrollTo({ top: p * maxScroll(), behavior: reducedMotion ? 'auto' : 'smooth' });
  },
});

if (debugDepth !== null) window.scrollTo(0, scrollOf(debugDepth) * maxScroll());
readScroll();
let smoothP = scrollP;

const canvas = document.getElementById('scene');
let renderer = null;
try {
  // the context is asked for first: three.js would otherwise print an error into the console
  const context = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: true, stencil: false, powerPreference: 'high-performance' });
  if (context) renderer = new THREE.WebGLRenderer({ canvas, context, antialias: false, alpha: false, stencil: false });
} catch {
  renderer = null;
}

if (!renderer) {
  // no WebGL2: the page stays a readable log of the dive
  document.documentElement.classList.add('no-webgl');
  canvas.remove();
  document.querySelector('.intro-lead').textContent = 'В этом браузере нет WebGL2, поэтому погружение показано журналом станций: все 22 остановки с фактами — от поверхности до дна.';
  setInterval(() => audio.update(0, performance.now() / 1000), 500);
} else {
  start();
}

function start() {
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 900);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  scene.fog = new THREE.FogExp2(0x000000, U.uFogDensity.value);
  const ambient = new THREE.AmbientLight(0xffffff, Math.PI);
  scene.add(ambient);
  // the submersible's lamp: rides with the camera, looks ahead and a little down
  const lamp = new THREE.SpotLight(0xfff0da, 0, 260, 0.62, 0.75, 1.4);
  lamp.position.set(0, 0, 0);
  lamp.target.position.set(0, -0.25, -1);
  camera.add(lamp, lamp.target);

  const water = createWater();
  const creatures = createCreatures();
  const landmarks = createLandmarks();
  scene.add(water.group, water.dome, creatures.group, landmarks.group);

  const post = createPost(renderer, scene, camera, { width: 2, height: 2, samples: window.innerWidth > 860 ? 4 : 0 });

  // ---- size and adaptive quality ----
  const baseRatio = Math.min(window.devicePixelRatio || 1, 2);
  let quality = 1;
  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const ratio = baseRatio * quality;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    post.setSize(w, h, ratio);
    U.uPixelRatio.value = ratio;
  }
  resize();
  window.addEventListener('resize', resize);

  // slow frames lower the render resolution step by step; fast ones bring it back
  let warm = 0, acc = 0, frames = 0;
  function adapt(dt) {
    if (fixedDt) return;
    if (warm++ < 90) return;
    acc += dt;
    if (++frames < 45) return;
    const average = acc / frames;
    acc = 0;
    frames = 0;
    if (average > 0.036 && quality > 0.55) { quality = Math.max(0.55, quality - 0.15); resize(); }
    else if (average < 0.017 && quality < 1) { quality = Math.min(1, quality + 0.1); resize(); }
  }

  // ---- input ----
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let pointerOn = 0, pointerTarget = 0;
  window.addEventListener('pointermove', (event) => {
    pointer.tx = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.ty = 1 - (event.clientY / window.innerHeight) * 2;
    pointerTarget = event.pointerType === 'touch' ? 0 : 1;
  }, { passive: true });
  document.addEventListener('mouseleave', () => { pointerTarget = 0; });
  window.addEventListener('scroll', readScroll, { passive: true });

  // a click in the open water sends a sonar ping
  let pingAge = -1;
  window.addEventListener('click', (event) => {
    if (event.target.closest('a, button, input, label')) return;
    U.uPing.value.set(camera.position.x, camera.position.y, camera.position.z, 0);
    pingAge = 0;
    audio.ping();
  });

  // ---- the camera's route ----
  // Stations that have something to show aim at it. The subject is given relative to the
  // camera (x right, y up, z back); the offset places it on the screen — in landscape it keeps
  // clear of the card, in portrait it stays above the card at the bottom.
  const LOOKS = [
    { d: 700, sigma: 60, at: [1, 0, -17], land: [0.45, 0], port: [0, 0.3] },
    { d: 1000, sigma: 120, at: [0, -5, -30], land: [-0.3, 0], port: [0, 0.3] },
    { d: 1600, sigma: 50, at: [3, -2, -12], land: [-0.5, 0.05], port: [0, 0.2] },
    { d: 3800, sigma: 70, at: [20, -12, -22], atPortrait: [4, -6, -30], land: [0.8, -0.35], port: [0, 0.45] },
    { d: 8848, sigma: 150, at: [6, -13, -26], land: [0.5, -0.1], port: [0, -0.3] },
    { d: 10994, sigma: 110, at: [3, -13.1, -34], land: [-0.5, 0], port: [0, 0.35] },
  ];
  const HALF_V = THREE.MathUtils.degToRad(31);
  const view = { yaw: 0, pitch: 0.26, roll: 0 };
  // the lamp looks along the submersible's nose and turns to the liner when the liner is near
  const LAMP_REST = new THREE.Vector3(0, -0.25, -1).normalize();
  const WRECK_CENTRE = new THREE.Vector3(11, -2, -46);
  const WRECK_CENTRE_PORTRAIT = new THREE.Vector3(4, -6, -30);
  const qInv = new THREE.Quaternion();
  const lampLocal = new THREE.Vector3();
  const lampWorld = new THREE.Vector3();

  const tmp = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const sunUv = new THREE.Vector2();
  const lampUv = new THREE.Vector2(0.5, 0.45);
  let time = 0;
  let last = performance.now();
  let ready = false;

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = fixedDt || Math.min(0.1, Math.max(0.001, (now - last) / 1000));
    last = now;
    time += dt;

    if (!frozen) smoothP = THREE.MathUtils.damp(smoothP, scrollP, 6, dt);
    const depth = depthAt(smoothP);
    U.uDepth.value = depth;
    U.uTime.value = time;

    // ---- water, light ----
    waterColor(depth, U.uFogColor.value);
    scene.fog.color.copy(U.uFogColor.value);
    U.uFogDensity.value = 0.019 + 0.005 * smooth01(400, 3000, depth);
    scene.fog.density = U.uFogDensity.value;
    const air = 1.0 * Math.exp(-depth / 140) + 0.03;
    U.uAmbientColor.value.setRGB(0.42 * air, 0.9 * air, air);
    ambient.color.copy(U.uAmbientColor.value);
    U.uSunStrength.value = Math.exp(-depth / 70);
    U.uBiolum.value = biolumAt(depth);
    U.uLightOn.value = smooth01(220, 650, depth);
    lamp.intensity = U.uLightOn.value * 700;

    // ---- camera ----
    pointer.x = THREE.MathUtils.damp(pointer.x, pointer.tx, 4, dt);
    pointer.y = THREE.MathUtils.damp(pointer.y, pointer.ty, 4, dt);
    pointerOn = THREE.MathUtils.damp(pointerOn, pointerTarget, 6, dt);
    U.uPointerOn.value = pointerOn;

    const [x, z] = pathAt(depth);
    const sway = reducedMotion ? 0 : 1;
    const drift = Math.sin(depth * 0.0011) * 0.12;
    let yaw = sway * Math.sin(time * 0.21) * 0.035 - pointer.x * 0.16 * pointerOn * sway;
    let pitch = THREE.MathUtils.lerp(0.26, -0.05, smooth01(0, 110, depth)) + sway * Math.sin(time * 0.17 + 1) * 0.02 + pointer.y * 0.1 * pointerOn * sway;
    const halfH = Math.atan(Math.tan(HALF_V) * camera.aspect);
    const portrait = camera.aspect < 0.8;
    let aimed = 0;
    for (const look of LOOKS) {
      const k = gauss(depth, look.d, look.sigma);
      if (k < 0.002) continue;
      const [dx, dy, dz] = portrait && look.atPortrait ? look.atPortrait : look.at;
      const [ux, uy] = portrait ? look.port : look.land;
      aimed += k;
      yaw += (Math.atan2(-dx, -dz) + ux * halfH) * k;
      pitch += (Math.atan2(dy, Math.hypot(dx, dz)) - uy * HALF_V) * k;
    }
    // between the stations the submersible looks where its route goes
    yaw += drift * (1 - Math.min(1, aimed));
    view.yaw = THREE.MathUtils.damp(view.yaw, yaw, 4, dt);
    view.pitch = THREE.MathUtils.damp(view.pitch, pitch, 4, dt);
    view.roll = THREE.MathUtils.damp(view.roll, sway * (Math.sin(time * 0.13) * 0.02 + Math.sin(time * 0.09 + 2) * 0.012), 3, dt);
    camera.position.set(x, yOf(depth) + sway * Math.sin(time * 0.5) * 0.06, z);
    camera.rotation.set(view.pitch, view.yaw, view.roll);
    camera.updateMatrixWorld();
    qInv.copy(camera.quaternion).invert();
    lampLocal.copy(LAMP_REST);
    const toWreck = gauss(depth, 3800, 70);
    if (toWreck > 0.002) lampLocal.lerp(tmp.copy(portrait ? WRECK_CENTRE_PORTRAIT : WRECK_CENTRE).applyQuaternion(qInv), toWreck).normalize();
    lamp.target.position.copy(lampLocal);
    U.uLightDir.value.copy(lampWorld.copy(lampLocal).applyQuaternion(camera.quaternion));
    tmp.copy(U.uLightDir.value).multiplyScalar(30).add(camera.position).project(camera);
    lampUv.set(tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5);
    // ---- the sonar ping ----
    if (pingAge >= 0) {
      pingAge += dt;
      U.uPing.value.w = pingAge;
      if (pingAge > 7) pingAge = -1;
    }

    // ---- inhabitants ----
    creatures.update(time, depth, camera.position);
    landmarks.update(time, depth, camera.position.y);
    water.update(depth, camera);
    if (creatures.whaleState.justEntered) audio.whale();
    audio.update(depth, time);

    // ---- pointer ray: what the visitor is looking at wakes up ----
    if (pointerOn > 0.01) {
      tmp.set(pointer.x, pointer.y, 0.5).unproject(camera).sub(camera.position).normalize();
      U.uPointerDir.value.copy(tmp);
    }

    // ---- image ----
    forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
    tmp.copy(U.uSunDir.value).multiplyScalar(200).add(camera.position).project(camera);
    sunUv.set(tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5);
    const facing = forward.dot(U.uSunDir.value);
    const rays = U.uSunStrength.value * smooth01(-0.2, 0.3, facing);
    post.render({
      time,
      sun: sunUv,
      sunStrength: rays,
      lamp: lampUv,
      lampOn: U.uLightOn.value,
      wobble: reducedMotion ? 0 : 0.0026,
      grain: reducedMotion ? 0.008 : 0.02,
      exposure: 1,
    });

    ui.update(depth, smoothP);
    adapt(dt);

    if (!ready) {
      ready = true;
      document.documentElement.classList.add('is-ready');
    }
  }
  requestAnimationFrame(frame);

  // for tests and the curious
  window.__depth = {
    U, camera, scene, renderer, creatures, landmarks, lamp,
    get depth() { return depthAt(smoothP); },
    get time() { return time; },
    get scroll() { return scrollP; },
    // debug: put the submersible at a depth at once, without a flight
    freezeAtDepth(metres) {
      smoothP = scrollP = scrollOf(Math.max(0, Math.min(MAX_DEPTH, metres)));
    },
  };
}
