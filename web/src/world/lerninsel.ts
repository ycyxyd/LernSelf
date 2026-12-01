// @ts-nocheck
// Lerninsel (Klasse 1 bis 3): Port des Entwurfs stufe1.html. Die Steine sind die Aufgaben von heute, die Truhe ist das Tagesziel.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { WorldHandle, WorldIO } from "./types";

export function mountLerninsel(canvas: HTMLCanvasElement, io: WorldIO): WorldHandle {

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); }
catch (e) { throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
scene.environmentIntensity = 0.25;
scene.fog = new THREE.Fog(0xEAD9FF, 45, 95);
const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 300);
const hemi = new THREE.HemisphereLight(0xDDEBFF, 0xFFD9C2, 1.4); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xFFF4E0, 2.4);
sun.position.set(8, 16, 10); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 50 });
sun.shadow.bias = -0.0005; scene.add(sun);
const rimLight = new THREE.DirectionalLight(0xB9A2FF, 0.9); rimLight.position.set(-10, 6, -8); scene.add(rimLight);

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...o });
function mesh(geo, m, shadow = true) { const x = new THREE.Mesh(geo, m); x.castShadow = shadow; x.receiveShadow = true; return x; }
function dispose(o) { o.traverse((c) => { c.geometry?.dispose(); const ms = Array.isArray(c.material) ? c.material : c.material ? [c.material] : []; ms.forEach((m) => { m.map?.dispose(); m.dispose(); }); }); }
const rnd = (a, b) => a + Math.random() * (b - a);
function starShape(R, r) { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, d = i % 2 ? r : R; i ? s.lineTo(Math.cos(a) * d, Math.sin(a) * d) : s.moveTo(Math.cos(a) * d, Math.sin(a) * d); } s.closePath(); return s; }

/* ================= Welten ================= */
function baseDisc(isl, top, rimC, under, flatUnder = true) {
  const g = mesh(new THREE.CylinderGeometry(9, 8.6, 1.2, 64), mat(top, { roughness: 0.95 })); g.position.y = -0.6; isl.add(g);
  const r = mesh(new THREE.TorusGeometry(8.85, 0.35, 16, 96), mat(rimC)); r.rotation.x = Math.PI / 2; r.position.y = -0.05; isl.add(r);
  const c = mesh(new THREE.ConeGeometry(8.6, 7, 9, 1), mat(under, { flatShading: flatUnder })); c.rotation.x = Math.PI; c.position.y = -4.7; isl.add(c);
}
const ring = (n, rMin, rMax) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + rnd(-0.2, 0.2), r = rnd(rMin, rMax); return [Math.cos(a) * r, Math.sin(a) * r]; });

function groundInsel(isl, root) {
  baseDisc(isl, 0x8FDC7A, 0x7AC968, 0xC89A6B);
  const trees = [];
  [[-6, -3.5, 1.2], [-4.6, -5.8, 0.9], [5.8, -4.2, 1.1], [6.8, 1.5, 0.8], [-7, 2.5, 0.85]].forEach(([x, z, s]) => {
    const g = new THREE.Group();
    const trunk = mesh(new THREE.CylinderGeometry(0.18 * s, 0.26 * s, 1.2 * s, 8), mat(0x9A6A43)); trunk.position.y = 0.6 * s; g.add(trunk);
    [[0, 1.6, 0, 0.95, 0x4CC38A], [0.45, 1.3, 0.2, 0.7, 0x5ED39A], [-0.4, 1.35, -0.1, 0.72, 0x3FB27C], [0, 2.2, 0, 0.6, 0x4CC38A]].forEach(([a, b, c, r, col]) => {
      const l = mesh(new THREE.IcosahedronGeometry(r * s, 1), mat(col, { flatShading: true })); l.position.set(a * s, b * s, c * s); g.add(l);
    });
    g.position.set(x, 0, z); isl.add(g); trees.push(g);
  });
  const flowers = ring(12, 4.2, 8).map(([x, z]) => giftInsel(isl, x, z));
  const clouds = [];
  for (let i = 0; i < 6; i++) {
    const c = new THREE.Group(), n = 4 + Math.floor(Math.random() * 3);
    for (let k = 0; k < n; k++) { const s = mesh(new THREE.SphereGeometry(rnd(0.8, 1.5), 20, 14), mat(0xFFFFFF, { roughness: 1 }), false); s.position.set(k * 0.9 - n * 0.45, rnd(0, 0.4), rnd(0, 0.6)); c.add(s); }
    c.position.set(rnd(-22, 22), rnd(5, 10), rnd(-16, -6)); c.userData.speed = rnd(0.3, 0.7); root.add(c); clouds.push(c);
  }
  return (time, dt) => {
    trees.forEach((t, i) => (t.rotation.z = Math.sin(time * 1.2 + i) * 0.03));
    flowers.forEach((f, i) => (f.rotation.z = Math.sin(time * 2 + i) * 0.08));
    clouds.forEach((c) => { c.position.x += c.userData.speed * dt; if (c.position.x > 26) c.position.x = -26; });
  };
}
function giftInsel(isl, x, z) {
  const g = new THREE.Group();
  const stem = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), mat(0x2E9E5B), false); stem.position.y = 0.25; g.add(stem);
  for (let i = 0; i < 5; i++) { const p = mesh(new THREE.SphereGeometry(0.13, 12, 8), mat(0xFF5A4E, { roughness: 0.5 }), false); const a = (i / 5) * Math.PI * 2; p.position.set(Math.cos(a) * 0.15, 0.55, Math.sin(a) * 0.15); p.scale.y = 0.6; g.add(p); }
  const c = mesh(new THREE.SphereGeometry(0.1, 12, 8), mat(0xFFC83D), false); c.position.y = 0.58; g.add(c);
  g.position.set(x, 0, z); g.rotation.y = Math.random() * 6; isl.add(g); return g;
}

function groundMeer(isl, root) {
  baseDisc(isl, 0xE9C88B, 0xD9B377, 0x6E5C86);
  const weeds = [];
  ring(9, 5.6, 8.2).forEach(([x, z], i) => {
    if (i % 3 === 0) {
      const g = new THREE.Group(), col = [0xFF7A9A, 0xFF9F5A, 0xB07CF0][i % 3 === 0 ? (i / 3) % 3 : 0];
      for (let k = 0; k < 5; k++) { const b = mesh(new THREE.CapsuleGeometry(0.13, rnd(0.6, 1.2), 6, 12), mat(col, { roughness: 0.6 })); b.position.set(rnd(-0.3, 0.3), 0.55, rnd(-0.3, 0.3)); b.rotation.set(rnd(-0.6, 0.6), 0, rnd(-0.6, 0.6)); g.add(b); }
      g.position.set(x, 0, z); isl.add(g);
    } else if (i % 3 === 1) {
      const b = mesh(new THREE.IcosahedronGeometry(rnd(0.5, 0.75), 2), mat([0x6FD3B8, 0xC77DFF, 0xFFB547][i % 3], { flatShading: true, roughness: 0.8 })); b.scale.y = 0.75; b.position.set(x, 0.35, z); isl.add(b);
    } else {
      const strand = new THREE.Group(); strand.position.set(x, 0, z); isl.add(strand);
      let parent = strand; const segs = [];
      for (let k = 0; k < 6; k++) { const s = new THREE.Group(); s.position.y = k ? 0.45 : 0; const c = mesh(new THREE.CapsuleGeometry(0.09, 0.32, 4, 8), mat(0x3FB27C), false); c.position.y = 0.22; s.add(c); parent.add(s); parent = s; segs.push(s); }
      weeds.push(segs);
    }
  });
  ring(6, 3.5, 8).forEach(([x, z]) => { const sh = mesh(new THREE.SphereGeometry(0.25, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xFFE1EC, { roughness: 0.4 }), false); sh.position.set(x, 0, z); sh.scale.set(1, 0.6, 1.2); isl.add(sh); });
  const fish = Array.from({ length: 7 }, (_, i) => {
    const g = new THREE.Group(), col = [0xFFB547, 0xFF7A9A, 0x5AC8FA, 0xFFE066][i % 4];
    const body = mesh(new THREE.SphereGeometry(0.35, 20, 14), mat(col, { roughness: 0.4 })); body.scale.set(1.3, 0.85, 0.5); g.add(body);
    const tail = mesh(new THREE.ConeGeometry(0.25, 0.4, 4), mat(col)); tail.rotation.z = Math.PI / 2; tail.position.x = -0.55; g.add(tail);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), mat(0x14234A)); eye.position.set(0.28, 0.08, 0.15); g.add(eye);
    g.userData = { r: rnd(9.5, 12.5), h: rnd(1.5, 5.5), sp: rnd(0.15, 0.35) * (i % 2 ? 1 : -1), ph: rnd(0, 6.28), tail };
    root.add(g); return g;
  });
  const N = 140, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) pos.set([rnd(-11, 11), rnd(0, 14), rnd(-11, 11)], i * 3);
  const bg = new THREE.BufferGeometry(); bg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const bubbles = new THREE.Points(bg, new THREE.PointsMaterial({ color: 0xE6FBFF, size: 0.22, transparent: true, opacity: 0.75 })); root.add(bubbles);
  const rays = new THREE.Mesh(new THREE.ConeGeometry(16, 30, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0xBFF6FF, transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false })); rays.position.y = 14; root.add(rays);
  return (time, dt) => {
    weeds.forEach((segs, i) => segs.forEach((s, k) => (s.rotation.z = Math.sin(time * 1.5 + i + k * 0.5) * 0.14)));
    fish.forEach((f) => { const d = f.userData, a = d.ph + time * d.sp; f.position.set(Math.cos(a) * d.r, d.h + Math.sin(time + d.ph) * 0.3, Math.sin(a) * d.r); f.rotation.y = d.sp > 0 ? -a - Math.PI / 2 : -a + Math.PI / 2; d.tail.rotation.y = Math.sin(time * 8) * 0.4; });
    for (let i = 0; i < N; i++) { pos[i * 3 + 1] += dt * (0.6 + (i % 5) * 0.15); if (pos[i * 3 + 1] > 14) pos[i * 3 + 1] = 0; }
    bg.attributes.position.needsUpdate = true; rays.rotation.y += dt * 0.05;
  };
}
function giftMeer(isl, x, z) {
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) { const a = mesh(new THREE.CapsuleGeometry(0.08, 0.3, 4, 8), mat(0xFFB547, { roughness: 0.6 }), false); a.rotation.z = Math.PI / 2; const p = new THREE.Group(); p.rotation.y = (i / 5) * Math.PI * 2; a.position.x = 0.2; p.add(a); g.add(p); }
  g.position.set(x, 0.1, z); isl.add(g); return g;
}

function groundWeltall(isl, root) {
  baseDisc(isl, 0xB4A9E6, 0x9F93DB, 0x6A5FB0);
  ring(8, 5.4, 8).forEach(([x, z]) => { const r = rnd(0.5, 1.1); const c = mesh(new THREE.CylinderGeometry(r, r * 1.1, 0.08, 24), mat(0x9C91D6), false); c.position.set(x, 0.02, z); isl.add(c); const d = mesh(new THREE.CylinderGeometry(r * 0.7, r * 0.7, 0.1, 24), mat(0x8A7FC8), false); d.position.set(x, 0.03, z); isl.add(d); });
  ring(6, 6, 8.2).forEach(([x, z]) => { const r = mesh(new THREE.DodecahedronGeometry(rnd(0.35, 0.7), 0), mat(0x9D8FE0, { flatShading: true })); r.position.set(x, 0.25, z); isl.add(r); });
  const crystals = ring(3, 6.5, 7.5).map(([x, z]) => { const g = new THREE.Group(); for (let k = 0; k < 3; k++) { const c = mesh(new THREE.OctahedronGeometry(rnd(0.25, 0.45), 0), new THREE.MeshStandardMaterial({ color: 0x9FF5FF, emissive: 0x4DE1FF, emissiveIntensity: 0.8, roughness: 0.2, flatShading: true })); c.scale.y = 1.8; c.position.set(rnd(-0.3, 0.3), 0.4, rnd(-0.3, 0.3)); c.rotation.z = rnd(-0.4, 0.4); g.add(c); } g.position.set(x, 0, z); isl.add(g); return g; });
  const planet = new THREE.Group(); planet.position.set(-13, 5, -22); root.add(planet);
  planet.add(mesh(new THREE.SphereGeometry(3, 40, 30), mat(0xFF9F7A, { roughness: 0.8, fog: false }), false));
  const pr = new THREE.Mesh(new THREE.RingGeometry(4, 5.6, 64), new THREE.MeshStandardMaterial({ color: 0xFFD7A8, side: THREE.DoubleSide, roughness: 0.7, fog: false })); pr.rotation.x = Math.PI / 2.4; planet.add(pr);
  const moon2 = mesh(new THREE.SphereGeometry(1.5, 32, 24), mat(0x7FD8FF, { fog: false }), false); moon2.position.set(14, 6, -22); root.add(moon2);
  const N = 900, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const r = rnd(55, 90), t = rnd(0, 6.28), p = Math.acos(rnd(-1, 1)); pos.set([r * Math.sin(p) * Math.cos(t), Math.abs(r * Math.cos(p)) - 10, r * Math.sin(p) * Math.sin(t)], i * 3); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  root.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xFFFFFF, size: 0.45, fog: false })));
  const sat = new THREE.Group(); root.add(sat);
  const sb = mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), mat(0xE8EEFF, { metalness: 0.4 })); sat.add(sb);
  [-1, 1].forEach((s) => { const p = mesh(new THREE.BoxGeometry(0.9, 0.05, 0.45), mat(0x2463EB, { metalness: 0.5, roughness: 0.3 })); p.position.x = 0.75 * s; sat.add(p); });
  return (time) => {
    planet.rotation.y = time * 0.05; moon2.rotation.y = time * 0.1;
    sat.position.set(Math.cos(time * 0.3) * 11, 6 + Math.sin(time * 0.6), Math.sin(time * 0.3) * 11); sat.rotation.y = time;
    crystals.forEach((g, i) => g.children.forEach((c) => (c.material.emissiveIntensity = 0.6 + Math.sin(time * 2 + i) * 0.4)));
  };
}
function giftWeltall(isl, x, z) {
  const c = mesh(new THREE.OctahedronGeometry(0.3, 0), new THREE.MeshStandardMaterial({ color: 0xFFE59A, emissive: 0xFFC83D, emissiveIntensity: 0.9, flatShading: true })); c.scale.y = 1.6;
  const g = new THREE.Group(); c.position.y = 0.45; g.add(c); g.position.set(x, 0, z); isl.add(g); return g;
}

/* ================= Begleitfiguren ================= */
function eyeWithShine(r, sx, sy, darkM) {
  const e = mesh(new THREE.SphereGeometry(r, 24, 16), darkM, false); e.scale.set(sx, sy, 0.7);
  const hl = new THREE.Mesh(new THREE.SphereGeometry(r * 0.3, 12, 8), new THREE.MeshBasicMaterial({ color: 0xFFFFFF })); hl.position.set(r * 0.4, r * 0.4, r * 0.65); e.add(hl); return e;
}
function cheekPair(head, x, y, z, rot) {
  [-1, 1].forEach((s) => { const c = new THREE.Mesh(new THREE.CircleGeometry(0.12, 24), new THREE.MeshBasicMaterial({ color: 0xFF9EBB, transparent: true, opacity: 0.7 })); c.position.set(x * s, y, z); c.rotation.y = rot * s; head.add(c); });
}

function buddyBunny() {
  const fur = new THREE.MeshPhysicalMaterial({ color: 0xFFFFFF, roughness: 0.9, sheen: 1, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xD9CCFF) });
  const pink = mat(0xFFAFC7), dark = mat(0x14234A, { roughness: 0.25 });
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const torso = mesh(new THREE.SphereGeometry(0.72, 40, 30), fur); torso.scale.set(1, 1.05, 0.95); torso.position.y = 0.85; body.add(torso);
  const belly = mesh(new THREE.SphereGeometry(0.5, 32, 24), mat(0xFFF1F6)); belly.scale.set(0.95, 1.05, 0.5); belly.position.set(0, 0.8, 0.45); body.add(belly);
  const head = new THREE.Group(); head.position.y = 1.95; body.add(head);
  const skull = mesh(new THREE.SphereGeometry(0.78, 48, 36), fur); skull.scale.set(1.08, 0.95, 1); head.add(skull);
  const ears = [-1, 1].map((side) => {
    const p = new THREE.Group(); p.position.set(0.32 * side, 0.55, -0.05);
    const e = mesh(new THREE.CapsuleGeometry(0.17, 0.85, 8, 20), fur); e.position.y = 0.55; p.add(e);
    const inner = mesh(new THREE.CapsuleGeometry(0.09, 0.62, 8, 16), pink); inner.position.set(0, 0.55, 0.11); inner.scale.z = 0.5; p.add(inner);
    p.rotation.z = -0.18 * side; head.add(p); return p;
  });
  const eyes = [-1, 1].map((s) => { const e = eyeWithShine(0.12, 1, 1.25, dark); e.position.set(0.27 * s, 0.05, 0.7); head.add(e); return e; });
  cheekPair(head, 0.46, -0.18, 0.62, 0.55);
  const nose = mesh(new THREE.SphereGeometry(0.07, 16, 12), mat(0xFF7A9A), false); nose.scale.set(1.3, 0.9, 1); nose.position.set(0, -0.12, 0.77); head.add(nose);
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.022, 8, 24, Math.PI), dark); mouth.rotation.z = Math.PI; mouth.position.set(0, -0.22, 0.76); head.add(mouth);
  const scarf = mesh(new THREE.TorusGeometry(0.58, 0.15, 16, 48), mat(0xFF5A4E, { roughness: 0.6 })); scarf.rotation.x = Math.PI / 2 + 0.15; scarf.position.y = 1.45; body.add(scarf);
  const tail = mesh(new THREE.SphereGeometry(0.22, 20, 14), fur); tail.position.set(0, 0.6, -0.7); body.add(tail);
  const arms = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.set(0.62 * s, 1.15, 0.1); const a = mesh(new THREE.CapsuleGeometry(0.14, 0.42, 8, 16), fur); a.position.y = -0.3; p.add(a); p.rotation.z = 0.35 * s; body.add(p); return p; });
  [-1, 1].forEach((s) => { const f = mesh(new THREE.SphereGeometry(0.26, 24, 16), fur); f.scale.set(1, 0.55, 1.5); f.position.set(0.32 * s, 0.12, 0.15); body.add(f); });
  return { root, body, head, eyes, eyeY: 1.25, arms, armBase: [-0.35, 0.35], armDir: [-1, 1], droop: ears[0], droopBase: 0.18, bubbleY: 3.6,
    idle: (t) => { ears[0].rotation.z = 0.18 + Math.sin(t * 1.7) * 0.08; ears[1].rotation.z = -0.18 + Math.sin(t * 1.9 + 1) * 0.08; } };
}

function buddyOcto() {
  const skin = new THREE.MeshPhysicalMaterial({ color: 0xB07CF0, roughness: 0.45, clearcoat: 0.7, clearcoatRoughness: 0.35 });
  const spotM = mat(0x8E5BD9), dark = mat(0x14234A, { roughness: 0.25 }), white = mat(0xFFFFFF, { roughness: 0.3 });
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const head = new THREE.Group(); head.position.y = 1.5; body.add(head);
  const skull = mesh(new THREE.SphereGeometry(0.95, 48, 36), skin); skull.scale.set(1, 1.1, 0.95); head.add(skull);
  [[0.4, 0.6, 0.6], [-0.55, 0.45, 0.55], [0.1, 0.9, 0.35], [-0.2, 0.7, -0.6]].forEach(([x, y, z]) => { const s = mesh(new THREE.SphereGeometry(0.12, 12, 8), spotM, false); s.scale.z = 0.3; s.position.set(x, y, z); s.lookAt(x * 3, y * 3, z * 3); head.add(s); });
  const eyes = [-1, 1].map((s) => {
    const g = new THREE.Group(); g.position.set(0.34 * s, 0.1, 0.78);
    const sc = mesh(new THREE.SphereGeometry(0.22, 24, 16), white, false); sc.scale.z = 0.6; g.add(sc);
    const pu = eyeWithShine(0.12, 1, 1.1, dark); pu.position.z = 0.1; g.add(pu); head.add(g); return g;
  });
  cheekPair(head, 0.6, -0.2, 0.72, 0.6);
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 8, 24, Math.PI), dark); mouth.rotation.z = Math.PI; mouth.position.set(0, -0.22, 0.9); head.add(mouth);
  const bow = new THREE.Group(); bow.position.set(0.45, 0.85, 0.3);
  [-1, 1].forEach((s) => { const w = mesh(new THREE.ConeGeometry(0.18, 0.35, 12), mat(0xFF5A4E)); w.rotation.z = (Math.PI / 2) * s; w.position.x = 0.18 * s; bow.add(w); });
  bow.add(mesh(new THREE.SphereGeometry(0.09, 12, 8), mat(0xFF5A4E))); head.add(bow);
  const tents = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2, piv = new THREE.Group(); piv.position.set(Math.cos(a) * 0.45, 0.65, Math.sin(a) * 0.45); piv.rotation.y = -a;
    const lift = new THREE.Group(); lift.rotation.z = -0.45; piv.add(lift);
    [[0.15, 0, 0.24], [0.42, -0.04, 0.21], [0.66, 0, 0.18], [0.86, 0.1, 0.14], [1.0, 0.24, 0.1]].forEach(([x, y, r]) => { const s = mesh(new THREE.SphereGeometry(r, 16, 12), skin); s.position.set(x, y, 0); lift.add(s); });
    body.add(piv); tents.push(lift);
  }
  const arms = [tents[4], tents[0]];
  return { root, body, head, eyes, eyeY: 1, arms, armBase: [-0.45, -0.45], armDir: [1, 1], droop: bow, droopBase: 0, bubbleY: 3.4,
    idle: (t) => tents.forEach((l, k) => { if (l !== arms[0] && l !== arms[1]) l.rotation.z = -0.45 + Math.sin(t * 2 + k) * 0.18; }) };
}

function buddyRobot() {
  const shell = new THREE.MeshPhysicalMaterial({ color: 0xF2F5FF, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2 });
  const accent = mat(0x5C7CFA, { roughness: 0.4 }), screen = mat(0x14234A, { roughness: 0.15, metalness: 0.2 });
  const glow = new THREE.MeshStandardMaterial({ color: 0x9FF5FF, emissive: 0x4DE1FF, emissiveIntensity: 1.6 });
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const torso = mesh(new RoundedBoxGeometry(1.25, 1.0, 0.95, 4, 0.28), shell); torso.position.y = 0.9; body.add(torso);
  const panel = mesh(new THREE.CircleGeometry(0.22, 32), mat(0xFF5A4E, { emissive: 0xFF5A4E, emissiveIntensity: 0.6 }), false); panel.position.set(0, 0.95, 0.48); body.add(panel);
  const head = new THREE.Group(); head.position.y = 2.0; body.add(head);
  head.add(mesh(new RoundedBoxGeometry(1.5, 1.08, 1.1, 4, 0.32), shell));
  const face = mesh(new RoundedBoxGeometry(1.18, 0.74, 0.1, 3, 0.05), screen, false); face.position.z = 0.52; head.add(face);
  const eyes = [-1, 1].map((s) => { const e = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.14, 6, 12), glow); e.position.set(0.27 * s, 0.06, 0.59); head.add(e); return e; });
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.03, 8, 24, Math.PI), glow); mouth.rotation.z = Math.PI; mouth.position.set(0, -0.14, 0.59); head.add(mouth);
  [-1, 1].forEach((s) => { const c = new THREE.Mesh(new THREE.CircleGeometry(0.08, 20), new THREE.MeshBasicMaterial({ color: 0xFF9EBB })); c.position.set(0.45 * s, -0.12, 0.585); head.add(c); });
  [-1, 1].forEach((s) => { const e = mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.14, 20), accent); e.rotation.z = Math.PI / 2; e.position.x = 0.8 * s; head.add(e); });
  const antenna = new THREE.Group(); antenna.position.y = 0.54; head.add(antenna);
  const stick = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 8), accent); stick.position.y = 0.22; antenna.add(stick);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), new THREE.MeshStandardMaterial({ color: 0xFFE59A, emissive: 0xFFC83D, emissiveIntensity: 1.5 })); ball.position.y = 0.5; antenna.add(ball);
  const arms = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.set(0.72 * s, 1.2, 0); const a = mesh(new THREE.CapsuleGeometry(0.12, 0.4, 6, 12), shell); a.position.y = -0.3; p.add(a); const h = mesh(new THREE.SphereGeometry(0.15, 16, 12), accent); h.position.y = -0.62; p.add(h); p.rotation.z = 0.2 * s; body.add(p); return p; });
  [-1, 1].forEach((s) => { const f = mesh(new RoundedBoxGeometry(0.42, 0.25, 0.6, 3, 0.1), accent); f.position.set(0.3 * s, 0.13, 0.05); body.add(f); });
  return { root, body, head, eyes, eyeY: 1, arms, armBase: [-0.2, 0.2], armDir: [-1, 1], droop: antenna, droopBase: 0, bubbleY: 3.8,
    idle: (t) => { antenna.rotation.z = Math.sin(t * 2.2) * 0.12; ball.material.emissiveIntensity = 1.2 + Math.sin(t * 4) * 0.6; } };
}

const THEMES = {
  insel: { bg: "linear-gradient(180deg, #9FD4FF, #FDF1FF)", fog: 0xEAD9FF, hemi: [0xDDEBFF, 0xFFD9C2], sun: 0xFFF4E0, dot: 0xF4EBD8,
    ground: groundInsel, gift: giftInsel, buddy: buddyBunny, conf: { shape: "paper", gravity: 9.8, colors: [0xFF5A4E, 0xFFC83D, 0x2BB673, 0x2463EB, 0xB07CF0, 0xFF8FA6] },
    hello: "Hallo! Ich bin <b>Lumi</b>. Tipp auf den gelben Stein, dann hüpfe ich hin.", tickle: ["Hihi, das kitzelt!", "Na, lernen wir was?", "Ich mag Mathe!"] },
  meer: { bg: "linear-gradient(180deg, #5FD3E6 0%, #2A8FC0 55%, #155A8A 100%)", fog: 0x2E8FB5, hemi: [0xBFF6FF, 0x1F5F7A], sun: 0xD8FFF8, dot: 0xFFF6E0,
    ground: groundMeer, gift: giftMeer, buddy: buddyOcto, conf: { shape: "bubble", gravity: -3, colors: [0xFFFFFF, 0xCFF8FF, 0xFFE59A, 0xFFC9E0] },
    hello: "Blubb! Ich bin <b>Oki</b>. Tipp auf den gelben Stein, dann schwimme ich hin.", tickle: ["Blubb blubb!", "Acht Arme, acht Ideen!", "Rechnen macht Spaß unter Wasser."] },
  weltall: { bg: "radial-gradient(ellipse at 50% 30%, #6C5BD4 0%, #2B2370 55%, #120F35 100%)", fog: 0x2B2370, hemi: [0xC9C2FF, 0x3A2F7A], sun: 0xFFF0D8, dot: 0xFFF3C4,
    ground: groundWeltall, gift: giftWeltall, buddy: buddyRobot, conf: { shape: "star", gravity: 5, colors: [0xFFE066, 0xFFFFFF, 0x7FE7FF, 0xFF9EBB, 0xC5A8FF] },
    hello: "Piep! Ich bin <b>Bip</b>. Tipp auf den gelben Stein, dann fliege ich hin.", tickle: ["Piep piep!", "Meine Antenne glüht vor Freude.", "Bereit zum Start?"] },
};

/* ================= Gemeinsame Teile ================= */
function numberTexture(text, bg, fg) {
  const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d");
  x.fillStyle = bg; x.beginPath(); x.arc(64, 64, 60, 0, Math.PI * 2); x.fill();
  x.fillStyle = fg; x.font = "800 72px 'Baloo 2', Nunito, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const pathPts = [[-4.8, 3.6], [-2.2, 1.8], [0.6, 3.4], [3.2, 1.4], [4.4, -1.6], [1.6, -3.4]];
const NST = Math.min(5, io.plan.length);
const pts = [...pathPts.slice(0, NST), pathPts[5]];
const STATE = [...Array.from({ length: NST }, (_, i) => (i === 0 ? "current" : "open")), "chest"];
function buildStones(isl, dotColor) {
  const list = pts.map(([x, z], i) => {
    const g = new THREE.Group(), st = STATE[i];
    const color = st === "done" ? 0x2BB673 : st === "current" ? 0xFFC83D : st === "chest" ? 0xB07CF0 : st === "open" ? 0x7FB2F8 : 0xC7D4EC;
    const base = mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.45, 40), mat(color, { roughness: 0.55 })); base.position.y = 0.23; g.add(base);
    const top = mesh(new THREE.CylinderGeometry(0.8, 0.95, 0.12, 40), mat(new THREE.Color(color).offsetHSL(0, 0, 0.08), { roughness: 0.45 })); top.position.y = 0.5; g.add(top);
    if (st !== "chest") {
      const label = new THREE.Mesh(new THREE.CircleGeometry(0.5, 32), new THREE.MeshBasicMaterial({ map: numberTexture(st === "done" ? "✓" : String(i + 1), st === "locked" ? "#AFBEDA" : st === "open" ? "#4E8FE8" : "#FFFFFF", st === "done" ? "#1C8A55" : st === "locked" ? "#FFFFFF" : st === "open" ? "#FFFFFF" : "#8A5A00"), transparent: true }));
      label.rotation.x = -Math.PI / 2; label.position.y = 0.57; g.add(label);
    } else {
      const box = mesh(new THREE.BoxGeometry(0.9, 0.55, 0.65), mat(0xC9853E)); box.position.y = 0.85; g.add(box);
      const lid = mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.9, 20, 1, false, 0, Math.PI), mat(0xD9964A)); lid.rotation.z = Math.PI / 2; lid.position.y = 1.12; g.add(lid);
      const lock = mesh(new THREE.BoxGeometry(0.18, 0.22, 0.05), mat(0xFFC83D, { metalness: 0.6, roughness: 0.3 })); lock.position.set(0, 0.95, 0.34); g.add(lock);
      g.userData.lid = lid;
    }
    if (st === "current") { const r = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.35, 48), new THREE.MeshBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0.8 })); r.rotation.x = -Math.PI / 2; r.position.y = 0.05; g.add(r); g.userData.ring = r; }
    g.position.set(x, 0, z); g.userData.index = i; g.userData.state = st; isl.add(g); return g;
  });
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    for (let k = 1; k < 4; k++) { const t = k / 4, d = mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.08, 16), mat(dotColor), false); d.position.set(ax + (bx - ax) * t, 0.04, az + (bz - az) * t); isl.add(d); }
  }
  return list;
}
function buildMedal(parent) {
  const m = new THREE.Group();
  const coin = mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.22, 64), new THREE.MeshStandardMaterial({ color: 0xC9D3E2, metalness: 0.9, roughness: 0.25 })); coin.rotation.x = Math.PI / 2; m.add(coin);
  m.add(mesh(new THREE.TorusGeometry(1.1, 0.09, 16, 64), new THREE.MeshStandardMaterial({ color: 0x9AA8BD, metalness: 1, roughness: 0.2 })));
  const s = new THREE.Shape(); s.moveTo(-0.55, 0); s.bezierCurveTo(-0.5, 0.45, 0.1, 0.55, 0.25, 0.25); s.bezierCurveTo(0.45, 0.45, 0.7, 0.3, 0.6, 0.05); s.bezierCurveTo(0.5, -0.35, -0.2, -0.45, -0.55, 0);
  const bird = mesh(new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 3 }), new THREE.MeshStandardMaterial({ color: 0x5AA9F0, metalness: 0.3, roughness: 0.35 })); bird.position.set(-0.05, -0.05, 0.08); m.add(bird);
  const rl = mesh(new THREE.BoxGeometry(0.45, 1.2, 0.05), mat(0x2463EB)); rl.position.set(-0.3, 1.6, -0.15); rl.rotation.z = 0.25; m.add(rl);
  const rr = mesh(new THREE.BoxGeometry(0.45, 1.2, 0.05), mat(0x2BB673)); rr.position.set(0.3, 1.6, -0.15); rr.rotation.z = -0.25; m.add(rr);
  const glow = new THREE.Mesh(new THREE.CircleGeometry(3.2, 48), new THREE.MeshBasicMaterial({ color: 0xFFE59A, transparent: true, opacity: 0, depthWrite: false })); glow.position.z = -0.4; m.add(glow);
  m.userData.glow = glow; m.visible = false; parent.add(m); return m;
}

/* ================= Aufbau je Welt ================= */
let key0 = "insel", stopped = false, raf = 0;
let root, world, island, ambient, stones, buddy, medal, theme, confetti, parts = [], gravity = 9.8, confShape = "paper", mood = "idle";
const tweens = [];
const dummy = new THREE.Object3D();
function buildConfetti(c, parent) {
  const N = reduce ? 60 : 240;
  let geo, m;
  if (c.shape === "bubble") { geo = new THREE.SphereGeometry(0.14, 14, 10); m = new THREE.MeshPhysicalMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0.6, roughness: 0.05, clearcoat: 1 }); }
  else if (c.shape === "star") { geo = new THREE.ShapeGeometry(starShape(0.22, 0.1)); m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.4, emissive: 0x332200 }); }
  else { geo = new THREE.PlaneGeometry(0.16, 0.28); m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.5 }); }
  confetti = new THREE.InstancedMesh(geo, m, N); confetti.instanceMatrix.setUsage(THREE.DynamicDrawUsage); confetti.frustumCulled = false;
  const cols = c.colors.map((x) => new THREE.Color(x));
  parts = Array.from({ length: N }, (_, i) => { confetti.setColorAt(i, cols[i % cols.length]); return { p: new THREE.Vector3(0, -99, 0), v: new THREE.Vector3(), r: new THREE.Euler(), s: new THREE.Vector3(), life: 0 }; });
  gravity = c.gravity; confShape = c.shape; parent.add(confetti);
}
function burst(at, power = 1) {
  parts.forEach((q) => {
    q.p.copy(at); q.p.y += 1.5; const a = Math.random() * Math.PI * 2, u = Math.random();
    if (confShape === "bubble") q.v.set(Math.cos(a) * (0.5 + u * 2.5) * power, rnd(0.5, 2.5), Math.sin(a) * (0.5 + u * 2.5) * power);
    else q.v.set(Math.cos(a) * (2 + u * 4) * power, rnd(6, 12) * power, Math.sin(a) * (2 + u * 4) * power);
    q.s.set(rnd(0, 8), rnd(0, 8), rnd(0, 8)); q.life = rnd(2.5, 3.6);
  });
}

function build(key) {
  tweens.length = 0; mood = "idle";
  if (root) { scene.remove(root); dispose(root); }
  theme = THEMES[key]; key0 = key;
  io.els.root.dataset.theme = key; io.els.root.style.background = theme.bg;
  scene.fog.color.setHex(theme.fog); hemi.color.setHex(theme.hemi[0]); hemi.groundColor.setHex(theme.hemi[1]); sun.color.setHex(theme.sun);
  root = new THREE.Group(); scene.add(root);
  world = new THREE.Group(); root.add(world);
  island = new THREE.Group(); world.add(island);
  ambient = theme.ground(island, root);
  stones = buildStones(island, theme.dot);
  buddy = theme.buddy(); buddy.root.scale.setScalar(0.8); buddy.root.position.set(pts[0][0], 0.55, pts[0][1]); island.add(buddy.root);
  buildConfetti(theme.conf, world);
  medal = buildMedal(root);
  say(NST ? io.text.hello[key] : io.text.empty);
}

/* ================= Kamera, Eingaben ================= */
let yaw = 0.35, pitch = 0.62, targetYaw = yaw, dist = 27;
function resize() { const w = canvas.clientWidth, h = canvas.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; dist = w < h ? 44 : 27; camera.fov = w < h ? 40 : 32; camera.updateProjectionMatrix(); }
window.addEventListener("resize", resize); resize();
let drag = null, moved = 0;
canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, yaw: targetYaw }; moved = 0; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener("pointermove", (e) => { if (!drag) return; const dx = e.clientX - drag.x; moved = Math.max(moved, Math.abs(dx)); targetYaw = drag.yaw - dx * 0.006; });
canvas.addEventListener("pointerup", (e) => { const wasDrag = moved > 6; drag = null; if (!wasDrag) pick(e); });
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pick(e) {
  const rc = canvas.getBoundingClientRect(); ndc.set(((e.clientX - rc.left) / rc.width) * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1); ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(stones, true)[0];
  if (hit) { let o = hit.object; while (o && o.userData.index === undefined) o = o.parent; tapStone(o); return; }
  if (ray.intersectObject(buddy.root, true)[0]) { action("wiggle"); say(io.text.tickle[key0][Math.floor(Math.random() * io.text.tickle[key0].length)]); }
}
function tapStone(s) {
  const st = s.userData.state, i = s.userData.index;
  if (st === "chest") {
    say(io.text.chest(io.goal)); wobble(s);
    if (io.goal.done >= io.goal.total) { const lid = s.userData.lid; tween(0.6, (t) => (lid.rotation.x = -1.2 * ease(t))); setTimeout(() => io.open(io.chestHref), reduce ? 200 : 1100); }
    return;
  }
  const item = io.plan[i];
  hopTo(i); say(io.text.stone(item));
  if (!stopped) setTimeout(() => { if (!stopped) io.open(item.href); }, reduce ? 250 : 1000);
}

/* ================= Animationen ================= */
function tween(dur, fn, done) { tweens.push({ t: 0, dur: reduce ? Math.min(dur, 0.25) : dur, fn, done }); }
const ease = (t) => 1 - Math.pow(1 - t, 3);
const back = (t) => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
function wobble(o) { tween(0.6, (t) => (o.rotation.z = Math.sin(t * Math.PI * 5) * 0.12 * (1 - t))); }
function squash() { const b = buddy.body; tween(0.35, (t) => { const s = Math.sin(t * Math.PI); b.scale.set(1 + s * 0.15, 1 - s * 0.18, 1 + s * 0.15); }); }
function hopTo(i) {
  const r = buddy.root, from = r.position.clone(), [x, z] = pts[i], to = new THREE.Vector3(x, 0.55, z);
  if (from.distanceTo(to) < 0.1) { action("jump"); return; }
  const look = Math.atan2(to.x - from.x, to.z - from.z);
  tween(0.75, (t) => { r.position.lerpVectors(from, to, ease(t)); r.position.y = 0.55 + Math.sin(t * Math.PI) * 1.6; r.rotation.y = look * Math.min(1, t * 3); buddy.body.scale.set(1 - Math.sin(t * Math.PI) * 0.08, 1 + Math.sin(t * Math.PI) * 0.12, 1); },
    () => { squash(); tween(0.5, (t) => (r.rotation.y = look * (1 - ease(t)))); });
}
function setArms(k) { buddy.arms.forEach((a, i) => (a.rotation.z = buddy.armBase[i] + buddy.armDir[i] * 2.3 * k)); }
function action(kind) {
  const b = buddy, r = b.root;
  if (kind === "jump") tween(0.6, (t) => (r.position.y = 0.55 + Math.sin(t * Math.PI) * 1.2), squash);
  if (kind === "wiggle") tween(0.7, (t) => (b.body.rotation.z = Math.sin(t * Math.PI * 4) * 0.15 * (1 - t)));
  if (kind === "shake") tween(0.6, (t) => (b.head.rotation.y = Math.sin(t * Math.PI * 4) * 0.35 * (1 - t)));
  if (kind === "cheer") {
    mood = "cheer";
    tween(1.1, (t) => { r.position.y = 0.55 + Math.abs(Math.sin(t * Math.PI * 2)) * 1.6; b.body.rotation.y = ease(t) * Math.PI * 2; setArms(Math.sin(Math.min(t * 3, 1) * Math.PI / 2)); },
      () => { b.body.rotation.y = 0; tween(0.5, (t) => setArms(1 - ease(t)), () => { mood = "idle"; squash(); }); });
  }
  if (kind === "comfort") {
    mood = "comfort";
    const a = b.arms[1], base = b.armBase[1], dir = b.armDir[1];
    tween(0.5, (t) => { b.head.rotation.z = 0.25 * ease(t); b.droop.rotation.z = b.droopBase + 0.8 * ease(t); a.rotation.z = base + dir * 1.6 * ease(t); });
    setTimeout(() => tween(0.6, (t) => { b.head.rotation.z = 0.25 * (1 - ease(t)); b.droop.rotation.z = b.droopBase + 0.8 * (1 - ease(t)); a.rotation.z = base + dir * 1.6 * (1 - ease(t)); }, () => (mood = "idle")), reduce ? 400 : 1900);
  }
}

const bubble = io.els.bubble;
function say(html) { bubble.innerHTML = html; bubble.classList.remove("pop"); void bubble.offsetWidth; bubble.classList.add("pop"); }
const banner = io.els.banner;
function showBanner(title, text) { io.els.bannerTitle.textContent = title; io.els.bannerText.textContent = text; banner.classList.remove("show"); void banner.offsetWidth; banner.classList.add("show"); }

function cheer(title, text) {
  action("cheer"); burst(buddy.root.position.clone().applyMatrix4(island.matrixWorld)); showBanner(title, text);
  say(io.text.right[Math.floor(Math.random() * io.text.right.length)]);
  const a = Math.random() * Math.PI * 2, f = theme.gift(island, Math.cos(a) * 3, Math.sin(a) * 3); f.scale.setScalar(0.01);
  tween(0.8, (t) => f.scale.setScalar(Math.max(0.01, back(t))));
}
function comfort() { action("comfort"); say(io.text.wrong[Math.floor(Math.random() * io.text.wrong.length)]); }

/* ================= Schleife ================= */
const clock = new THREE.Clock(); let blinkAt = 2; const tmp = new THREE.Vector3(); let wasAlive = false;
function frame() {
  if (stopped) return;
  const dt = Math.min(clock.getDelta(), 0.05), time = clock.elapsedTime;
  for (let i = tweens.length - 1; i >= 0; i--) { const w = tweens[i]; w.t += dt; const k = Math.min(1, w.t / w.dur); w.fn(k); if (k >= 1) { tweens.splice(i, 1); w.done && w.done(); } }
  yaw += (targetYaw - yaw) * 0.08;
  camera.position.set(Math.sin(yaw) * dist * Math.cos(pitch), Math.sin(pitch) * dist, Math.cos(yaw) * dist * Math.cos(pitch)); camera.lookAt(0, 0.2, 0);
  if (!reduce) {
    island.position.y = Math.sin(time * 0.8) * 0.15; ambient(time, dt);
    if (mood === "idle") { buddy.body.scale.y = 1 + Math.sin(time * 2.2) * 0.025; buddy.head.rotation.y = Math.sin(time * 0.6) * 0.18; buddy.idle(time); }
    stones.forEach((s) => { if (s.userData.ring) { const k = (time % 1.6) / 1.6; s.userData.ring.scale.setScalar(1 + k * 0.6); s.userData.ring.material.opacity = 0.8 * (1 - k); s.position.y = Math.sin(time * 3) * 0.06; } });
  }
  blinkAt -= dt;
  if (blinkAt < 0) { buddy.eyes.forEach((e) => (e.scale.y = buddy.eyeY * 0.15)); if (blinkAt < -0.12) { buddy.eyes.forEach((e) => (e.scale.y = buddy.eyeY)); blinkAt = rnd(2.5, 5.5); } }
  let alive = false;
  parts.forEach((q, i) => {
    if (q.life > 0) {
      alive = true; q.life -= dt; q.v.y -= gravity * dt;
      if (confShape === "bubble") { q.v.x += Math.sin(time * 3 + i) * dt; } else q.v.multiplyScalar(0.985);
      q.p.addScaledVector(q.v, dt); if (gravity > 0 && q.p.y < 0.1) { q.p.y = 0.1; q.v.set(0, 0, 0); }
      q.r.x += q.s.x * dt; q.r.y += q.s.y * dt; q.r.z += q.s.z * dt;
      dummy.position.copy(q.p); dummy.rotation.copy(q.r); dummy.scale.setScalar(Math.min(1, q.life));
    } else { dummy.position.set(0, -99, 0); dummy.scale.setScalar(0); }
    dummy.updateMatrix(); confetti.setMatrixAt(i, dummy.matrix);
  });
  if (alive || wasAlive) { confetti.instanceMatrix.needsUpdate = true; if (confetti.instanceColor) confetti.instanceColor.needsUpdate = true; }
  wasAlive = alive;
  tmp.set(0, buddy.bubbleY, 0); buddy.root.localToWorld(tmp); tmp.project(camera);
  const bx = (tmp.x * 0.5 + 0.5) * canvas.clientWidth, by = (-tmp.y * 0.5 + 0.5) * canvas.clientHeight, bw = bubble.offsetWidth, bh = bubble.offsetHeight;
  bubble.style.transform = `translate(${Math.min(Math.max(12, bx - 30), canvas.clientWidth - bw - 12)}px, ${Math.max(90, by - bh - 14)}px)`;
  renderer.render(scene, camera);
  raf = requestAnimationFrame(frame);
}
build(io.style in THEMES ? io.style : "insel");
frame();
return {
  dispose() {
    stopped = true; cancelAnimationFrame(raf);
    window.removeEventListener("resize", resize);
    scene.remove(root); dispose(root); pmrem.dispose(); renderer.dispose();
  },
  setStyle: (k) => { if (THEMES[k]) build(k); },
  cheer, comfort, say,
};

}
