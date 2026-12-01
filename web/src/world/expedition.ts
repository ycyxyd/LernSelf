// @ts-nocheck
// Expedition (Klasse 4 bis 6): Port des Entwurfs stufe2.html. Jede Station ist eine Einheit des Kurses, das Fahrzeug zeigt die aktuelle.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { Stage2IO, WorldHandle } from "./types";

export function mountExpedition(canvas: HTMLCanvasElement, io: Stage2IO): WorldHandle {

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); }
catch (e) { throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture; scene.environmentIntensity = 0.3;
scene.fog = new THREE.Fog(0xE8A08E, 38, 120);
const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 300);
const hemi = new THREE.HemisphereLight(0xFFD9B8, 0x3B5BA0, 1.2); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xFFB07A, 3.0); sun.position.set(-18, 14, 8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 80 }); sun.shadow.bias = -0.0006; scene.add(sun);
const fill = new THREE.DirectionalLight(0x8FA8FF, 0.8); fill.position.set(14, 8, -10); scene.add(fill);

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, ...o });
function mesh(g, m, cast = true) { const x = new THREE.Mesh(g, m); x.castShadow = cast; x.receiveShadow = true; return x; }
function dispose(o) { o.traverse((c) => { c.geometry?.dispose(); const ms = Array.isArray(c.material) ? c.material : c.material ? [c.material] : []; ms.forEach((m) => { m.map?.dispose(); m.dispose(); }); }); }
const rnd = (a, b) => a + Math.random() * (b - a);

const SLOTS = [
  { p: [-12, 5], r: 3.2, mark: 0 }, { p: [-5.5, 8.5], r: 2.8, mark: 1 }, { p: [0, 2], r: 3.6 },
  { p: [7, 6.5], r: 2.9 }, { p: [11.5, -1.5], r: 3.0 }, { p: [4.5, -7.5], r: 2.7 },
];
const UN = io.units.slice(0, 6);
const CUR0 = Math.max(0, UN.findIndex((u) => u.state === "current"));
const OFF = Math.max(0, Math.min(2 - CUR0, 6 - UN.length));   // aktuelle Station möglichst in die Mitte
const ISL = UN.map((u, i) => ({ ...SLOTS[i + OFF], name: u.name, state: u.state, prog: u.prog, href: u.href }));
const CUR = CUR0;

/* ================= Umgebungen ================= */
function waterEnv(root, color, amp) {
  const geo = new THREE.PlaneGeometry(140, 140, 90, 90); geo.rotateX(-Math.PI / 2);
  const w = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.2, metalness: 0.1, flatShading: true, transparent: true, opacity: 0.94 })); w.receiveShadow = true; root.add(w);
  const pos = geo.attributes.position, base = Float32Array.from(pos.array);
  return (time) => { for (let i = 0; i < pos.count; i++) { const x = base[i * 3], z = base[i * 3 + 2]; pos.array[i * 3 + 1] = (Math.sin(x * 0.28 + time * 1.1) * 0.18 + Math.cos(z * 0.22 + time * 0.9) * 0.16) * amp; } pos.needsUpdate = true; geo.computeVertexNormals(); };
}
function snowEnv(root) {
  const N = 600, pos = new Float32Array(N * 3); for (let i = 0; i < N; i++) pos.set([rnd(-30, 30), rnd(0, 25), rnd(-30, 30)], i * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  root.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xFFFFFF, size: 0.25, transparent: true, opacity: 0.9 })));
  const floes = []; for (let i = 0; i < 14; i++) { const f = mesh(new THREE.CylinderGeometry(rnd(0.6, 1.4), rnd(0.7, 1.5), 0.3, 6), mat(0xF4FAFF, { roughness: 0.5 })); f.position.set(rnd(-24, 24), 0.05, rnd(-20, 16)); if (Math.hypot(f.position.x, f.position.z) < 15) f.position.x += 16; f.rotation.y = rnd(0, 6); root.add(f); floes.push(f); }
  return (time, dt) => { for (let i = 0; i < N; i++) { pos[i * 3 + 1] -= dt * (1 + (i % 4) * 0.3); pos[i * 3] += Math.sin(time + i) * dt * 0.3; if (pos[i * 3 + 1] < 0) pos[i * 3 + 1] = 25; } g.attributes.position.needsUpdate = true; floes.forEach((f, i) => (f.position.y = 0.05 + Math.sin(time + i) * 0.08)); };
}
function spaceEnv(root) {
  const N = 2000, pos = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const r = rnd(50, 110), t = rnd(0, 6.28), p = Math.acos(rnd(-1, 1)); pos.set([r * Math.sin(p) * Math.cos(t), r * Math.cos(p), r * Math.sin(p) * Math.sin(t)], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xFFFFFF, size: 0.4, fog: false })); root.add(stars);
  const tex = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"); const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,.9)"); gr.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  [[0x8B5CF6, -30, 10, -40, 40], [0x2EC4B6, 30, -5, -45, 36], [0xFF7A9A, 0, 20, -50, 30]].forEach(([c, x, y, z, s]) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: c, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); sp.position.set(x, y, z); sp.scale.setScalar(s); root.add(sp); });
  const sunM = new THREE.Mesh(new THREE.SphereGeometry(4, 32, 24), new THREE.MeshBasicMaterial({ color: 0xFFD27A, fog: false })); sunM.position.set(-34, 14, -40); root.add(sunM);
  const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0xFFB547, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); sunGlow.position.copy(sunM.position); sunGlow.scale.setScalar(26); root.add(sunGlow);
  return (time) => { stars.rotation.y = time * 0.004; };
}

/* ================= Stationen ================= */
function trees(g, d, crownCol, snowy) {
  for (let k = 0; k < 3 + (d.i % 3); k++) {
    const a = rnd(0, 6.28), rr = d.r * rnd(0.45, 0.85), tr = new THREE.Group(); tr.position.set(Math.cos(a) * rr, 1.4, Math.sin(a) * rr);
    const trunk = mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.5, 5), mat(0x7A5234)); trunk.position.y = 0.25; tr.add(trunk);
    const crown = mesh(new THREE.ConeGeometry(0.45, 1.1, 6), mat(crownCol)); crown.position.y = 0.95; tr.add(crown);
    if (snowy) { const cap = mesh(new THREE.ConeGeometry(0.25, 0.45, 6), mat(0xFFFFFF)); cap.position.y = 1.32; tr.add(cap); }
    g.add(tr);
  }
}
function crystalAndPie(g, topY) {
  const cols = [0xFF7A59, 0xFFC857, 0x2EC4B6, 0x5C7CFA], pie = new THREE.Group(); pie.position.set(-1.3, topY + 0.05, 0.6);
  cols.forEach((c, k) => { const w = mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.25 + (k === 0 ? 0.2 : 0), 24, 1, false, (k * Math.PI) / 2, Math.PI / 2), mat(c, { flatShading: false, roughness: 0.5 })); w.position.y = 0.12; pie.add(w); });
  g.add(pie);
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), new THREE.MeshStandardMaterial({ color: 0x7FF5E8, emissive: 0x2EC4B6, emissiveIntensity: 1.2, roughness: 0.15, flatShading: true }));
  crystal.position.set(0.6, topY + 2, -0.3); crystal.castShadow = true; g.add(crystal);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.7, 14, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0x7FF5E8, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.set(0.6, topY + 7.6, -0.3); g.add(beam);
  g.userData.crystal = crystal; g.userData.beam = beam; g.userData.crystalY = topY + 2;
}
function fogCap(g, d, y, color = 0xF4F0FF) {
  const f = new THREE.Group();
  for (let k = 0; k < 6; k++) { const c = mesh(new THREE.SphereGeometry(rnd(0.45, 0.75), 14, 10), new THREE.MeshStandardMaterial({ color, roughness: 1, transparent: true, opacity: 0.6, depthWrite: false }), false); const a = (k / 6) * Math.PI * 2; c.position.set(Math.cos(a) * d.r * 0.75, y + rnd(0, 0.4), Math.sin(a) * d.r * 0.75); f.add(c); }
  g.add(f); g.userData.fog = f;
}
function lighthouse(g, y) {
  const t1 = mesh(new THREE.CylinderGeometry(0.42, 0.55, 2.4, 12), mat(0xFFFFFF, { flatShading: false })); t1.position.y = y + 1.2; g.add(t1);
  const band = mesh(new THREE.CylinderGeometry(0.47, 0.5, 0.5, 12), mat(0xE5533C, { flatShading: false })); band.position.y = y + 1; g.add(band);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), new THREE.MeshStandardMaterial({ color: 0xFFE9A8, emissive: 0xFFC857, emissiveIntensity: 2 })); lamp.position.y = y + 2.6; g.add(lamp);
  const cap = mesh(new THREE.ConeGeometry(0.5, 0.5, 12), mat(0xE5533C)); cap.position.y = y + 3.05; g.add(cap); g.userData.lamp = lamp;
}
function windmill(g, y) {
  const body = mesh(new THREE.CylinderGeometry(0.4, 0.6, 2, 8), mat(0xF4E3C8)); body.position.y = y + 1; g.add(body);
  const roof = mesh(new THREE.ConeGeometry(0.55, 0.7, 8), mat(0x8C4B2F)); roof.position.y = y + 2.35; g.add(roof);
  const blades = new THREE.Group(); blades.position.set(0, y + 1.8, 0.62);
  for (let k = 0; k < 4; k++) { const b = mesh(new THREE.BoxGeometry(0.22, 1.5, 0.04), mat(0xFFFFFF)); b.position.y = 0.75; const piv = new THREE.Group(); piv.rotation.z = (k * Math.PI) / 2; piv.add(b); blades.add(piv); }
  g.add(blades); g.userData.blades = blades;
}
function igloo(g, y) {
  const dome = mesh(new THREE.SphereGeometry(0.9, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xF7FBFF, { flatShading: false, roughness: 0.4 })); dome.position.y = y; g.add(dome);
  const door = mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.6, 16, 1, false, 0, Math.PI), mat(0xEAF3FF, { flatShading: false })); door.rotation.x = Math.PI / 2; door.rotation.z = Math.PI / 2; door.position.set(0, y, 0.85); g.add(door);
  const hole = mesh(new THREE.CircleGeometry(0.25, 16, 0, Math.PI), mat(0x2A3A66)); hole.position.set(0, y, 1.16); g.add(hole);
}
function snowman(g, y) {
  [[0.5, 0.45], [0.36, 1.15], [0.26, 1.68]].forEach(([r, h]) => { const s = mesh(new THREE.SphereGeometry(r, 20, 14), mat(0xFFFFFF, { flatShading: false, roughness: 0.6 })); s.position.y = y + h; g.add(s); });
  const nose = mesh(new THREE.ConeGeometry(0.06, 0.3, 8), mat(0xFF7A45)); nose.rotation.x = Math.PI / 2; nose.position.set(0, y + 1.68, 0.38); g.add(nose);
  const hat = mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.3, 16), mat(0x2A3A66, { flatShading: false })); hat.position.y = y + 2.02; g.add(hat);
  const scarf = mesh(new THREE.TorusGeometry(0.3, 0.07, 8, 20), mat(0xFF5A4E)); scarf.rotation.x = Math.PI / 2; scarf.position.y = y + 1.45; g.add(scarf);
}
function flagBase(g, y, col) {
  const dome = mesh(new THREE.SphereGeometry(0.7, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0xBFE9FF, transparent: true, opacity: 0.55, roughness: 0.1, clearcoat: 1 })); dome.position.y = y; g.add(dome);
  const pole = mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.8, 6), mat(0xDDDDDD)); pole.position.set(1, y + 0.9, 0); g.add(pole);
  const flag = mesh(new THREE.PlaneGeometry(0.7, 0.45), new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide })); flag.position.set(1.35, y + 1.55, 0); g.add(flag); g.userData.flag = flag;
}

function stationGrass(d) {
  const g = new THREE.Group();
  const top = mesh(new THREE.CylinderGeometry(d.r, d.r * 0.96, 0.7, 6), mat(d.state === "locked" ? 0x8F9FB8 : d.state === "done" ? 0x6CCB7B : 0x86D96A)); top.position.y = 1.05; g.add(top);
  const cliff = mesh(new THREE.CylinderGeometry(d.r * 0.96, d.r * 0.7, 1.8, 6), mat(d.state === "locked" ? 0x8A8296 : 0xD29A6A)); cliff.position.y = -0.2; g.add(cliff);
  const under = mesh(new THREE.ConeGeometry(d.r * 0.7, 3, 6), mat(0xA8774F)); under.rotation.x = Math.PI; under.position.y = -2.6; g.add(under);
  trees(g, d, d.state === "locked" ? 0x7E8CA3 : 0x2F9E6B, false);
  if (d.mark === 0) lighthouse(g, 1.4); if (d.mark === 1) windmill(g, 1.4);
  if (d.state === "current") crystalAndPie(g, 1.4);
  if (d.state === "locked") fogCap(g, d, 1.9);
  return g;
}
function stationIce(d) {
  const g = new THREE.Group();
  const top = mesh(new THREE.CylinderGeometry(d.r, d.r * 0.96, 0.7, 6), mat(d.state === "locked" ? 0xC9D6EA : 0xFFFFFF, { roughness: 0.5 })); top.position.y = 1.05; g.add(top);
  const cliff = mesh(new THREE.CylinderGeometry(d.r * 0.96, d.r * 0.72, 1.8, 6), new THREE.MeshStandardMaterial({ color: 0x9FD3F5, roughness: 0.15, metalness: 0.1, flatShading: true, transparent: true, opacity: 0.92 })); cliff.position.y = -0.2; g.add(cliff);
  const under = mesh(new THREE.ConeGeometry(d.r * 0.72, 3, 6), new THREE.MeshStandardMaterial({ color: 0x6FB5E8, roughness: 0.2, flatShading: true })); under.rotation.x = Math.PI; under.position.y = -2.6; g.add(under);
  trees(g, d, d.state === "locked" ? 0x7E8CA3 : 0x2F7F68, true);
  if (d.mark === 0) igloo(g, 1.4); if (d.mark === 1) snowman(g, 1.4);
  if (d.state === "current") crystalAndPie(g, 1.4);
  if (d.state === "locked") fogCap(g, d, 1.9, 0xFFFFFF);
  return g;
}
const PLANET = [0x6CCB9A, 0xFFB86B, 0x9C7CF0, 0x6FB5E8, 0xFF8FA6, 0xE0C36B];
function stationPlanet(d) {
  const g = new THREE.Group(), pr = d.r * 0.8;
  const col = d.state === "locked" ? 0x5A6488 : PLANET[d.i];
  const ball = mesh(new THREE.IcosahedronGeometry(pr, 3), mat(col, { roughness: 0.7 })); ball.position.y = 1.4 - pr; g.add(ball);
  if (d.i % 2 === 1) { const ring = new THREE.Mesh(new THREE.RingGeometry(pr * 1.3, pr * 1.7, 64), new THREE.MeshStandardMaterial({ color: 0xFFE3B5, side: THREE.DoubleSide, transparent: true, opacity: d.state === "locked" ? 0.3 : 0.85 })); ring.rotation.x = Math.PI / 2.3; ring.position.y = ball.position.y; g.add(ring); g.userData.pring = ring; }
  if (d.mark === 0) flagBase(g, 1.4, 0x2EC4B6); if (d.mark === 1) flagBase(g, 1.4, 0xFFC857);
  if (d.state === "current") crystalAndPie(g, 1.4);
  if (d.state === "locked") { const shell = new THREE.Mesh(new THREE.SphereGeometry(pr * 1.15, 32, 24), new THREE.MeshBasicMaterial({ color: 0x8B7CFF, transparent: true, opacity: 0.12, depthWrite: false })); shell.position.y = ball.position.y; g.add(shell); }
  g.userData.ball = ball;
  return g;
}

/* ================= Fahrzeuge ================= */
function stripes(a, b) { const c = document.createElement("canvas"); c.width = 256; c.height = 64; const x = c.getContext("2d"); for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? a : b; x.fillRect(i * 32, 0, 32, 64); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function airship() {
  const s = new THREE.Group();
  const balloon = mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.MeshStandardMaterial({ map: stripes("#FFF1DE", "#FF7A59"), roughness: 0.6 })); balloon.scale.set(1.8, 1.05, 1.05); balloon.rotation.x = Math.PI / 2; s.add(balloon);
  [[0, 0.5], [0, -0.5]].forEach(([, z]) => { const f = mesh(new THREE.BoxGeometry(0.7, 0.6, 0.05), mat(0xFF7A59)); f.position.set(-1.7, 0, z); s.add(f); });
  const fin = mesh(new THREE.BoxGeometry(0.7, 0.05, 0.6), mat(0xFF7A59)); fin.position.set(-1.7, 0.55, 0); s.add(fin);
  const gondola = mesh(new THREE.BoxGeometry(1.0, 0.38, 0.55), mat(0x8C5A36)); gondola.position.y = -1.45; s.add(gondola);
  [[-0.4, -0.22], [0.4, -0.22], [-0.4, 0.22], [0.4, 0.22]].forEach(([x, z]) => { const r = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.75, 4), mat(0x3B2A1E), false); r.position.set(x, -0.95, z); s.add(r); });
  const prop = new THREE.Group(); prop.position.set(-0.62, -1.45, 0); s.add(prop);
  for (let k = 0; k < 2; k++) { const b = mesh(new THREE.BoxGeometry(0.04, 0.6, 0.1), mat(0xD9D9E3)); b.rotation.x = (k * Math.PI) / 2; prop.add(b); }
  return { obj: s, scale: 1.05, height: 7, anim: (t, dt) => (prop.rotation.x += dt * 18) };
}
function balloon() {
  const s = new THREE.Group();
  const env = mesh(new THREE.SphereGeometry(1.3, 40, 30), new THREE.MeshStandardMaterial({ map: stripes("#FFFFFF", "#5C7CFA"), roughness: 0.55 })); env.scale.y = 1.15; env.position.y = 0.6; s.add(env);
  const neck = mesh(new THREE.CylinderGeometry(0.35, 0.6, 0.6, 20), mat(0x5C7CFA, { flatShading: false })); neck.position.y = -0.75; s.add(neck);
  const basket = mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.45, 12), mat(0xB07A48)); basket.position.y = -1.6; s.add(basket);
  [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]].forEach(([x, z]) => { const r = mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.6, 4), mat(0x3B2A1E), false); r.position.set(x, -1.2, z); s.add(r); });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.35, 10), new THREE.MeshBasicMaterial({ color: 0xFFB547 })); flame.position.y = -1.1; s.add(flame);
  return { obj: s, scale: 1.1, height: 7.5, noTurn: true, anim: (t) => flame.scale.set(1, 0.8 + Math.sin(t * 20) * 0.25, 1) };
}
function rocket() {
  const s = new THREE.Group(), body = new THREE.Group(); body.rotation.z = -Math.PI / 2; s.add(body);
  const hull = mesh(new THREE.CylinderGeometry(0.45, 0.5, 1.8, 24), new THREE.MeshStandardMaterial({ color: 0xF2F5FF, roughness: 0.3, metalness: 0.3 })); body.add(hull);
  const nose = mesh(new THREE.ConeGeometry(0.45, 0.9, 24), mat(0xFF5A4E, { flatShading: false, roughness: 0.4 })); nose.position.y = 1.35; body.add(nose);
  const win = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 20), new THREE.MeshStandardMaterial({ color: 0x7FD8FF, emissive: 0x2E8FB8, emissiveIntensity: 0.6, roughness: 0.1 })); win.rotation.x = Math.PI / 2; win.position.set(0, 0.35, 0.45); body.add(win);
  for (let k = 0; k < 3; k++) { const f = mesh(new THREE.BoxGeometry(0.06, 0.6, 0.5), mat(0xFF5A4E)); const p = new THREE.Group(); p.rotation.y = (k * Math.PI * 2) / 3; f.position.set(0, -0.75, 0.5); p.add(f); body.add(p); }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.0, 16), new THREE.MeshBasicMaterial({ color: 0xFFC857, transparent: true, opacity: 0.9 })); flame.rotation.x = Math.PI; flame.position.y = -1.4; body.add(flame);
  const flame2 = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.6, 16), new THREE.MeshBasicMaterial({ color: 0xFFFFFF })); flame2.rotation.x = Math.PI; flame2.position.y = -1.25; body.add(flame2);
  return { obj: s, scale: 0.9, height: 6.5, anim: (t) => { flame.scale.y = 0.85 + Math.sin(t * 30) * 0.2; body.rotation.x = t * 0.6; } };
}

const THEMES = {
  inseln: { bg: "linear-gradient(180deg, #23396F 0%, #5C6FC4 38%, #E89A86 72%, #FFC9A0 100%)", fog: [0xE8A08E, 38, 120], hemi: [0xFFD9B8, 0x3B5BA0, 1.2], sun: [0xFFB07A, 3.0],
    env: (r) => waterEnv(r, 0x1D6E9E, 1), station: stationGrass, vehicle: airship, routeCol: 0xFFF3D6 },
  sterne: { bg: "radial-gradient(ellipse at 40% 30%, #3B2F8F 0%, #1A1550 50%, #0A0826 100%)", fog: [0x120F3A, 50, 160], hemi: [0xC9C2FF, 0x2A2060, 1.1], sun: [0xFFE2C0, 2.6],
    env: spaceEnv, station: stationPlanet, vehicle: rocket, routeCol: 0x9FE7FF },
  eis: { bg: "linear-gradient(180deg, #7FB8F5 0%, #CFE4FF 55%, #F4F8FF 100%)", fog: [0xDDEBFA, 40, 120], hemi: [0xFFFFFF, 0x8FB3E0, 1.3], sun: [0xFFF6EA, 2.3],
    env: (r) => { const w = waterEnv(r, 0x3F8FC8, 0.5), s = snowEnv(r); return (t, dt) => { w(t); s(t, dt); }; }, station: stationIce, vehicle: balloon, routeCol: 0x2A5A9A },
};

/* ================= Aufbau ================= */
let root, islands = [], ship, veh, ambient, badge, halo, theme, shipAt = CUR, flying = false, key0 = "inseln", stopped = false, raf = 0;
const tweens = [];
const shipHome = (i) => new THREE.Vector3(ISL[i].p[0] + 3.2, veh.height, ISL[i].p[1] + 1.5);
function build(key) {
  tweens.length = 0; flying = false;
  if (root) { scene.remove(root); dispose(root); }
  theme = THEMES[key]; key0 = key; io.els.root.style.background = theme.bg; io.els.root.dataset.theme = key; shipAt = CUR;
  scene.fog.color.setHex(theme.fog[0]); scene.fog.near = theme.fog[1]; scene.fog.far = theme.fog[2];
  hemi.color.setHex(theme.hemi[0]); hemi.groundColor.setHex(theme.hemi[1]); hemi.intensity = theme.hemi[2]; sun.color.setHex(theme.sun[0]); sun.intensity = theme.sun[1];
  root = new THREE.Group(); scene.add(root);
  ambient = theme.env(root);
  islands = ISL.map((d, i) => { const g = theme.station({ ...d, i }); g.position.set(d.p[0], 0, d.p[1]); g.userData = { ...g.userData, ...d, index: i }; root.add(g); return g; });
  const rm = new THREE.LineDashedMaterial({ color: theme.routeCol, dashSize: 0.5, gapSize: 0.35, transparent: true, opacity: 0.85 });
  for (let i = 0; i < ISL.length - 1; i++) {
    const a = new THREE.Vector3(ISL[i].p[0], 1.6, ISL[i].p[1]), b = new THREE.Vector3(ISL[i + 1].p[0], 1.6, ISL[i + 1].p[1]), m = a.clone().lerp(b, 0.5); m.y = 4.2;
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(new THREE.QuadraticBezierCurve3(a, m, b).getPoints(40)), rm.clone());
    if (ISL[i + 1].state === "locked") line.material.opacity = 0.35; line.computeLineDistances(); root.add(line);
  }
  veh = theme.vehicle(); ship = veh.obj; ship.scale.setScalar(veh.scale); root.add(ship); ship.position.copy(shipHome(shipAt)); ship.rotation.set(0, 0, 0);
  badge = new THREE.Group();
  const frame = mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.28, 6), new THREE.MeshStandardMaterial({ color: 0xFFC857, metalness: 0.9, roughness: 0.3 })); frame.rotation.x = Math.PI / 2; frame.rotation.y = Math.PI / 6; badge.add(frame);
  const inner = mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.32, 6), new THREE.MeshStandardMaterial({ color: 0x1B2B5C, metalness: 0.4, roughness: 0.5 })); inner.rotation.x = Math.PI / 2; inner.rotation.y = Math.PI / 6; badge.add(inner);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.8, 0), new THREE.MeshStandardMaterial({ color: 0x7FF5E8, emissive: 0x2EC4B6, emissiveIntensity: 0.9, roughness: 0.1, flatShading: true })); gem.position.z = 0.45; gem.scale.set(0.8, 1, 0.5); badge.add(gem);
  halo = new THREE.Mesh(new THREE.RingGeometry(1.5, 2.6, 6), new THREE.MeshBasicMaterial({ color: 0xFFE3A3, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); halo.position.z = -0.2; halo.rotation.z = Math.PI / 6; badge.add(halo);
  badge.visible = false; root.add(badge);
  say(io.text.coach, ISL.length ? io.text.hello[key] : io.text.empty);
}

/* ================= Kamera, Eingaben ================= */
let yaw = 0.15, targetYaw = 0.15, dist = 32, pitch = 0.5;
const look = new THREE.Vector3(0, 0, 1), lookTarget = look.clone();
function resize() { const w = canvas.clientWidth, h = canvas.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; dist = w < h ? 50 : 32; camera.updateProjectionMatrix(); }
window.addEventListener("resize", resize); resize();
let drag = null, moved = 0;
canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, yaw: targetYaw }; moved = 0; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener("pointermove", (e) => { if (drag) { const dx = e.clientX - drag.x; moved = Math.max(moved, Math.abs(dx)); targetYaw = drag.yaw - dx * 0.005; } });
canvas.addEventListener("pointerup", (e) => { const was = moved > 6; drag = null; if (!was) pick(e); });

const labelsBox = io.els.labels; labelsBox.textContent = "";
const labels = ISL.map((d) => {
  const el = document.createElement("div"); el.className = "label " + d.state;
  el.innerHTML = (d.state === "locked" ? '<svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>' : "") + '<span></span><span class="chip"></span>';
  el.querySelector("span:not(.chip)").textContent = d.name; el.querySelector(".chip").textContent = d.prog; labelsBox.appendChild(el); return el;
});

function tween(dur, fn, done) { tweens.push({ t: 0, dur: reduce ? Math.min(dur, 0.25) : dur, fn, done }); }
const ease = (t) => 1 - Math.pow(1 - t, 3);
const back = (t) => { const c = 1.6; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const coach = io.els.coach;
function say(head, html, warn = false) { io.els.coachHead.textContent = head; io.els.coachText.innerHTML = html; coach.classList.toggle("warn", warn); coach.classList.remove("pop"); void coach.offsetWidth; coach.classList.add("pop"); }
function toast(title, text) { const t = io.els.toast; io.els.toastTitle.textContent = title; io.els.toastText.textContent = text; t.classList.remove("show"); void t.offsetWidth; t.classList.add("show"); }
function bump(el) { el.classList.remove("bump"); void el.offsetWidth; el.classList.add("bump"); }
function screenOf(v) { const p = v.clone().project(camera); return { x: (p.x * 0.5 + 0.5) * canvas.clientWidth, y: (-p.y * 0.5 + 0.5) * canvas.clientHeight }; }

function flyTo(i) {
  if (i === shipAt) return;
  const from = ship.position.clone(), to = shipHome(i), mid = from.clone().lerp(to, 0.5); mid.y += 3;
  const curve = new THREE.QuadraticBezierCurve3(from, mid, to), d = to.clone().sub(from);
  flying = true;
  tween(1.6, (t) => { ship.position.copy(curve.getPoint(ease(t))); if (!veh.noTurn) ship.rotation.y = Math.atan2(-d.z, d.x); ship.rotation.z = veh.noTurn ? 0 : Math.sin(t * Math.PI) * 0.12; }, () => { shipAt = i; ship.rotation.z = 0; flying = false; });
  lookTarget.set(ISL[i].p[0] * 0.5, 0, ISL[i].p[1] * 0.5 + 1);
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pick(e) {
  const rc = canvas.getBoundingClientRect(); ndc.set(((e.clientX - rc.left) / rc.width) * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1); ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(islands, true)[0]; if (!hit) return;
  let o = hit.object; while (o && o.userData.index === undefined) o = o.parent; const d = o.userData;
  if (d.state === "locked") { say(io.text.coach, io.text.locked(d.name), true); tween(0.5, (t) => (o.rotation.z = Math.sin(t * Math.PI * 4) * 0.04 * (1 - t))); return; }
  flyTo(d.index);
  say(io.text.coach, d.state === "done" ? io.text.done(d.name) : io.text.current(d.name));
  if (!stopped) setTimeout(() => { if (!stopped) io.open(d.href); }, reduce ? 300 : 1500);
}

function shock(at, color) {
  const r = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.0, 64), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })); r.rotation.x = -Math.PI / 2; r.position.set(at.x, 0.5, at.z); root.add(r);
  tween(1.2, (t) => { r.scale.setScalar(1 + t * 7); r.material.opacity = 0.9 * (1 - t); }, () => { root.remove(r); r.geometry.dispose(); r.material.dispose(); });
}
function cheer(title, text) {
  const isl = islands[shipAt]; if (!isl) return;
  shock(isl.position, 0x7FF5E8); toast(title, text);
  const c = isl.userData.crystal;
  if (c) tween(0.9, (t) => { c.rotation.y += 0.25 * (1 - t); c.scale.setScalar(1 + Math.sin(t * Math.PI) * 0.45); c.material.emissiveIntensity = 1.2 + Math.sin(t * Math.PI) * 2.5; });
  say(io.text.coach, io.text.right[Math.floor(Math.random() * io.text.right.length)]);
}
function comfort() { say(io.text.tip, io.text.wrong[Math.floor(Math.random() * io.text.wrong.length)], true); }

/* ================= Schleife ================= */
const clock = new THREE.Clock(), tmp = new THREE.Vector3();
function loop() {
  if (stopped) return;
  const dt = Math.min(clock.getDelta(), 0.05), time = clock.elapsedTime;
  for (let i = tweens.length - 1; i >= 0; i--) { const w = tweens[i]; w.t += dt; const k = Math.min(1, w.t / w.dur); w.fn(k); if (k >= 1) { tweens.splice(i, 1); w.done && w.done(); } }
  yaw += (targetYaw - yaw) * 0.06; look.lerp(lookTarget, 0.04); if (!drag && !reduce) targetYaw += dt * 0.012;
  camera.position.set(look.x + Math.sin(yaw) * dist * Math.cos(pitch), Math.sin(pitch) * dist, look.z + Math.cos(yaw) * dist * Math.cos(pitch)); camera.lookAt(look);
  if (!reduce) {
    ambient(time, dt);
    islands.forEach((g, i) => {
      const u = g.userData; g.position.y = Math.sin(time * 0.7 + i * 1.3) * 0.18;
      if (u.blades) u.blades.rotation.z += dt * 1.2; if (u.lamp) u.lamp.material.emissiveIntensity = 1.6 + Math.sin(time * 3 + i) * 0.6;
      if (u.crystal) { u.crystal.rotation.y += dt * 0.8; u.crystal.position.y = u.crystalY + Math.sin(time * 2) * 0.2; u.beam.material.opacity = 0.14 + Math.sin(time * 2) * 0.05; }
      if (u.fog) u.fog.rotation.y += dt * 0.1; if (u.ball) u.ball.rotation.y += dt * 0.15; if (u.flag) u.flag.rotation.y = Math.sin(time * 3 + i) * 0.3;
    });
    if (!flying) ship.position.y = shipHome(shipAt).y + Math.sin(time * 1.6) * 0.15; veh.anim(time, dt);
  }
  islands.forEach((g, i) => { tmp.set(0, 5.2, 0); g.localToWorld(tmp); const s = screenOf(tmp), el = labels[i]; el.style.transform = `translate(${s.x - el.offsetWidth / 2}px, ${s.y}px)`; });
  renderer.render(scene, camera);
  raf = requestAnimationFrame(loop);
}
build(io.style in THEMES ? io.style : "inseln");
if (ISL[CUR]) { look.set(ISL[CUR].p[0] * 0.5, 0, ISL[CUR].p[1] * 0.5 + 1); lookTarget.copy(look); }
loop();
return {
  dispose() {
    stopped = true; cancelAnimationFrame(raf);
    window.removeEventListener("resize", resize);
    labelsBox.textContent = "";
    if (root) { scene.remove(root); dispose(root); } pmrem.dispose(); renderer.dispose();
  },
  setStyle: (k) => { if (THEMES[k]) build(k); },
  cheer, comfort, say: (html) => say(io.text.coach, html),
};

}
