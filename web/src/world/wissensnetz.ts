// @ts-nocheck
// Wissensnetz (Klasse 7 bis 13): Port des Entwurfs stufe3.html. Knoten sind Themen je Klasse, Linien die Reihenfolge innerhalb einer Einheit.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import type { Stage3IO, WorldHandle } from "./types";

export function mountWissensnetz(canvas: HTMLCanvasElement, io: Stage3IO): WorldHandle {
let stopped = false, raf = 0, focusTargetInit = null;

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); }
catch (e) { throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setClearColor(0x060914, 1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x060914, 0.018);
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400);
camera.position.set(22, 10, 26);
const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.06, enablePan: false, minDistance: 14, maxDistance: 60, autoRotate: !reduce, autoRotateSpeed: 0.35, rotateSpeed: 0.6 });
const ambientL = new THREE.AmbientLight(0x8090C0, 0.6); scene.add(ambientL);
const hemiL = new THREE.HemisphereLight(0xFFFFFF, 0xC9D2E6, 0); scene.add(hemiL);
scene.add(camera);
const key_ = new THREE.PointLight(0x9FB5FF, 120, 80); key_.position.set(10, 20, 10); scene.add(key_);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.95, 0.65, 0.12);
composer.addPass(bloom);
composer.addPass(new OutputPass());

/* ---------- Sterne ---------- */
let stars;
{
  const n = 2200, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const r = 60 + Math.random() * 90, t = Math.random() * Math.PI * 2, p = Math.acos(2 * Math.random() - 1); pos.set([r * Math.sin(p) * Math.cos(t), r * Math.cos(p), r * Math.sin(p) * Math.sin(t)], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xAFC0FF, size: 0.35, sizeAttenuation: true, transparent: true, opacity: 0.7, fog: false })); scene.add(stars);
}

/* ---------- Themen ---------- */
const T = io.nodes.map((n) => [n.id, n.name, n.grade, n.status, n.mastery, n.href]);
const E = io.edges.filter(([a, b]) => io.nodes.some((n) => n.id === a) && io.nodes.some((n) => n.id === b));
const THEMES = {
  neon: { clear: 0x060914, fog: 0.018, bloom: [0.95, 0.12], stars: true, solid: false, ambient: 0.6, hemi: 0, ring: 0x3A4A8A,
    col: { mastered: 0x6CF0A8, current: 0x4DE1FF, review: 0xFFB547, locked: 0x4A5480 }, edge: { live: 0x4DE1FF, done: 0x2F8F66, idle: 0x3A4A8A }, accent: 0x4DE1FF, ach: 0x8B7CFF, extra: null },
  hell: { clear: 0xEEF1F8, fog: 0.012, bloom: [0, 1], stars: false, solid: true, ambient: 0.5, hemi: 1.6, ring: 0xC3CCE0,
    col: { mastered: 0x18A974, current: 0x1F5FE0, review: 0xE08A00, locked: 0xC3CAD9 }, edge: { live: 0x1F5FE0, done: 0x7CCFAE, idle: 0xC6CEDF }, accent: 0x1F5FE0, ach: 0x6B4FE0, extra: "paper" },
  synth: { clear: 0x12052B, fog: 0.014, bloom: [0.85, 0.42], stars: true, solid: false, ambient: 0.5, hemi: 0, ring: 0x7B2FF7,
    col: { mastered: 0x3DFFB0, current: 0x2DE2E6, review: 0xFF9F1C, locked: 0x5B3E8C }, edge: { live: 0xFF2E97, done: 0x7B2FF7, idle: 0x4A2A7A }, accent: 0xFF2E97, ach: 0xFF2E97, extra: "synth" },
  ink: { clear: 0xEEE7DA, fog: 0.016, bloom: [0, 1], stars: false, solid: true, ink: true, ambient: 0.75, hemi: 1.2, ring: 0x9A9184,
    col: { mastered: 0x26221E, current: 0xB8321E, review: 0xA8741F, locked: 0xBDB5A8 }, edge: { live: 0xB8321E, done: 0x3A3632, idle: 0xC2BAAC }, accent: 0x1F1B17, ach: 0xB8321E, extra: "ink" },
};
let theme = THEMES.neon;
const COL = {};
function setPalette() { Object.entries(theme.col).forEach(([k, v]) => (COL[k] = new THREE.Color(v))); }
setPalette();
const STATUS_TEXT = io.text.status;

const nodes = {}, nodeMeshes = [], gradeLabels = [], gradeRings = [];
const byGrade = {};
T.forEach((t) => (byGrade[t[2]] = byGrade[t[2]] || []).push(t));
const haloTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"); const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,255,255,.35)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();

Object.entries(byGrade).forEach(([grade, list], gi) => {
  const y = (Number(grade) - 8.5) * 4.6;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(8.5, 0.02, 6, 160), new THREE.MeshBasicMaterial({ color: 0x3A4A8A, transparent: true, opacity: 0.45 }));
  ring.rotation.x = Math.PI / 2; ring.position.y = y; scene.add(ring); gradeRings.push(ring);
  list.forEach((t, i) => {
    const a = (i / list.length) * Math.PI * 2 + gi * 0.55, r = 8.5;
    const g = new THREE.Group(); g.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.42, 32, 24), new THREE.MeshStandardMaterial({ color: 0x0A0F22, emissive: COL[t[3]].clone(), emissiveIntensity: t[3] === "locked" ? 0.35 : 1.6, roughness: 0.3 }));
    g.add(core);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: COL[t[3]].clone(), transparent: true, opacity: t[3] === "locked" ? 0.15 : 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.scale.setScalar(t[3] === "current" ? 3.4 : 2.2); g.add(halo);
    let orbit = null;
    if (t[3] === "current") { orbit = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.025, 8, 64), new THREE.MeshBasicMaterial({ color: 0x4DE1FF })); g.add(orbit); }
    g.userData = { id: t[0], name: t[1], grade: t[2], status: t[3], mastery: t[4], href: t[5], core, halo, orbit };
    scene.add(g); nodes[t[0]] = g; nodeMeshes.push(core); core.userData.node = g;
  });
  const gl = document.createElement("div"); gl.className = "glabel"; gl.textContent = io.text.grade(grade); io.els.labels.appendChild(gl);
  gl.userData = new THREE.Vector3(-9.8, y + 0.3, 0); gradeLabels.push(gl);
});

/* ---------- Verbindungen und Impulse ---------- */
const edges = E.map(([a, b]) => {
  const A = nodes[a].position, B = nodes[b].position, mid = A.clone().lerp(B, 0.5).multiplyScalar(0.85);
  const curve = new THREE.QuadraticBezierCurve3(A.clone(), mid, B.clone());
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(48)), new THREE.LineBasicMaterial({ color: 0x3A4A8A, transparent: true, opacity: 0.55 }));
  scene.add(line);
  const pulses = [0, 1, 2].map((k) => { const p = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: 0x4DE1FF })); p.visible = false; scene.add(p); return { m: p, off: k / 3 }; });
  return { a, b, curve, line, pulses };
});
function refreshEdges() {
  edges.forEach((e) => {
    const sa = nodes[e.a].userData.status, sb = nodes[e.b].userData.status;
    const live = sa === "mastered" && (sb === "current" || sb === "review");
    const done = sa === "mastered" && sb === "mastered";
    e.line.material.color.setHex(live ? theme.edge.live : done ? theme.edge.done : theme.edge.idle); e.line.material.opacity = live ? 0.9 : done ? 0.7 : 0.5;
    e.pulses.forEach((p) => { p.m.visible = live && !reduce; p.m.material.color.setHex(theme.edge.live); });
  });
}
refreshEdges();

/* ---------- Beschriftungen, Auswahl ---------- */
const labelBox = io.els.labels;
const nlabels = Object.values(nodes).map((g) => { const el = document.createElement("div"); el.className = "nlabel " + g.userData.status; el.textContent = g.userData.name; labelBox.appendChild(el); g.userData.label = el; return el; });
function setStatus(g, st) {
  const d = g.userData; d.status = st; d.label.className = "nlabel " + st;
  paintNode(g);
  if (st === "current" && !d.orbit) { d.orbit = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.025, 8, 64), new THREE.MeshBasicMaterial({ color: theme.col.current })); g.add(d.orbit); }
  if (st !== "current" && d.orbit) { g.remove(d.orbit); d.orbit = null; }
  refreshEdges();
}
function paintNode(g) {
  const d = g.userData, st = d.status, c = COL[st], m = d.core.material;
  if (theme.solid) { m.color.copy(c); m.emissive.copy(c); m.emissiveIntensity = 0.12; m.roughness = 0.45; }
  else { m.color.setHex(0x0A0F22); m.emissive.copy(c); m.emissiveIntensity = st === "locked" ? 0.35 : 1.6; m.roughness = 0.3; }
  d.halo.material.color.copy(c); d.halo.material.blending = theme.solid ? THREE.NormalBlending : THREE.AdditiveBlending; d.halo.material.needsUpdate = true;
  d.halo.material.opacity = theme.ink ? (st === "locked" ? 0.18 : 0.42) : theme.solid ? (st === "current" ? 0.35 : 0.15) : st === "locked" ? 0.15 : 0.55;
  d.halo.scale.setScalar(theme.ink ? (st === "current" ? 3.8 : 2.8) : st === "current" ? 3.4 : 2.2);
  if (d.orbit) d.orbit.material.color.setHex(theme.col.current);
}
const CUR = (io.nodes.find((n) => n.status === "current") || io.nodes[0] || {}).id;
let selected = nodes[CUR], current = nodes[CUR];
function showPanel(g) {
  if (!g) return;
  const d = g.userData; selected = g;
  io.onSelect({ id: d.id, name: d.name, grade: d.grade, status: d.status, mastery: d.mastery, href: d.href });
}
showPanel(selected);
if (selected) focusTargetInit = selected.position.clone().multiplyScalar(0.6);

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), tip = io.els.tip;
function hitAt(e) { const rc = canvas.getBoundingClientRect(); ndc.set(((e.clientX - rc.left) / rc.width) * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1); ray.setFromCamera(ndc, camera); const h = ray.intersectObjects(nodeMeshes)[0]; return h ? h.object.userData.node : null; }
canvas.addEventListener("pointermove", (e) => {
  const g = hitAt(e); canvas.style.cursor = g ? "pointer" : "grab";
  if (g) { const d = g.userData; tip.querySelector("b").textContent = d.name; tip.querySelector("span").textContent = `${STATUS_TEXT[d.status]} · ${d.mastery} %`; const rc = canvas.getBoundingClientRect(); tip.style.transform = `translate(${e.clientX - rc.left + 14}px, ${e.clientY - rc.top + 14}px)`; tip.style.opacity = 1; }
  else tip.style.opacity = 0;
});
let down = null;
canvas.addEventListener("pointerdown", (e) => (down = { x: e.clientX, y: e.clientY }));
canvas.addEventListener("pointerup", (e) => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
  const g = hitAt(e); if (!g) return;
  showPanel(g); focusTarget.copy(g.position).multiplyScalar(0.6);
  const d = g.userData;
  const pre = E.filter((x) => x[1] === d.id).map((x) => nodes[x[0]].userData.name);
  tutor(io.text.tutor, d.status === "mastered" ? io.text.mastered(d.name, d.mastery) : d.status === "review" ? io.text.review(d.name) : d.status === "current" ? io.text.current(d.name) : io.text.open(d.name, pre), false);
});
const focusTarget = focusTargetInit ? focusTargetInit.clone() : new THREE.Vector3();

/* ---------- Rückmeldungen ---------- */
const tweens = [];
function tween(dur, fn, done) { tweens.push({ t: 0, dur: reduce ? Math.min(dur, 0.25) : dur, fn, done }); }
const ease = (t) => 1 - Math.pow(1 - t, 3);
const tutorEl = io.els.tutor;
function tutor(head, html, warn = false) { io.els.tutorHead.textContent = head; io.els.tutorText.innerHTML = html; tutorEl.classList.remove("pop"); void tutorEl.offsetWidth; tutorEl.classList.add("pop"); tutorEl.classList.toggle("warn", warn); }
function toast(small, title) { const t = io.els.toast; io.els.toastSmall.textContent = small; io.els.toastTitle.textContent = title; t.classList.remove("show"); void t.offsetWidth; t.classList.add("show"); }
function screenOf(v) { const p = v.clone().project(camera); return { x: (p.x * 0.5 + 0.5) * canvas.clientWidth, y: (-p.y * 0.5 + 0.5) * canvas.clientHeight }; }
function floatText(v, text) {
  const s = screenOf(v), el = document.createElement("div"); el.className = "float"; el.textContent = text; io.els.root.appendChild(el);
  el.animate([{ transform: `translate(${s.x + 16}px, ${s.y}px)`, opacity: 0 }, { transform: `translate(${s.x + 16}px, ${s.y - 20}px)`, opacity: 1, offset: 0.2 }, { transform: `translate(${s.x + 16}px, ${s.y - 70}px)`, opacity: 0 }], { duration: 1500, easing: "ease-out" }).onfinish = () => el.remove();
}
function shockwave(at, color) {
  if (theme.ink) {
    const r = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.25, 64), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
    r.position.copy(at); r.lookAt(camera.position); scene.add(r);
    tween(1.4, (t) => { r.scale.setScalar(1 + ease(t) * 4); r.material.opacity = 0.7 * (1 - t); }, () => { scene.remove(r); r.geometry.dispose(); r.material.dispose(); });
    return;
  }
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: 0.9 }));
  m.position.copy(at); scene.add(m);
  tween(1.1, (t) => { m.scale.setScalar(1 + ease(t) * 5); m.material.opacity = 0.9 * (1 - t); m.rotation.y += 0.02; }, () => scene.remove(m));
}
function cheer(small, title) {
  const g = current; if (!g) return; const d = g.userData;
  shockwave(g.position, theme.accent); toast(small, title);
  const base = d.core.material.emissiveIntensity; tween(0.6, (t) => { d.core.material.emissiveIntensity = base + Math.sin(t * Math.PI) * (theme.solid ? 0.8 : 4); }, () => paintNode(g));
  tutor(io.text.tutor, io.text.right[Math.floor(Math.random() * io.text.right.length)]);
}
function comfort() {
  const g = current; if (!g) return; const d = g.userData;
  tween(1.0, (t) => { const on = Math.sin(t * Math.PI * 6) > 0, c = on ? COL.review : COL[d.status]; d.core.material.emissive.copy(c); if (theme.solid) d.core.material.color.copy(c); d.halo.material.color.copy(c); }, () => paintNode(g));
  tutor(io.text.hint, io.text.wrong[Math.floor(Math.random() * io.text.wrong.length)], true);
}
const holo = new THREE.Group();
const holoOuter = new THREE.Mesh(new THREE.IcosahedronGeometry(2, 1), new THREE.MeshBasicMaterial({ color: 0x8B7CFF, wireframe: true, transparent: true, opacity: 0.8 }));
const holoInner = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), new THREE.MeshStandardMaterial({ color: 0x120A30, emissive: 0x8B7CFF, emissiveIntensity: 2, flatShading: true }));
const holoRing = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.03, 8, 96), new THREE.MeshBasicMaterial({ color: 0x4DE1FF, transparent: true, opacity: 0.9 }));
holo.add(holoOuter, holoInner, holoRing); holo.visible = false; scene.add(holo);
const sealMesh = (() => {
  const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d");
  x.fillStyle = "#B8321E"; x.fillRect(8, 8, 240, 240); x.strokeStyle = "#FFF3E6"; x.lineWidth = 8; x.strokeRect(26, 26, 204, 204);
  x.fillStyle = "#FFF3E6"; x.font = "150px 'Ma Shan Zheng', 'Noto Serif SC', serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("优", 128, 136);
  for (let i = 0; i < 260; i++) { x.clearRect(Math.random() * 256, Math.random() * 256, Math.random() * 3, Math.random() * 3); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide })); m.visible = false; holo.add(m); return m;
})();

/* ---------- Stile ---------- */
let extra = null;
function sunTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, "#F9C80E"); g.addColorStop(0.55, "#FF2E97"); g.addColorStop(1, "#7B2FF7");
  x.fillStyle = g; x.beginPath(); x.arc(128, 128, 126, 0, Math.PI * 2); x.fill();
  x.globalCompositeOperation = "destination-out"; for (let i = 0; i < 7; i++) { const yy = 150 + i * 15; x.fillRect(0, yy, 256, 3 + i * 1.4); }
  return new THREE.CanvasTexture(c);
}
function inkMountains(darkness, layers) {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 384; const x = c.getContext("2d");
  for (let l = 0; l < layers; l++) {
    const base = 200 + l * 60, a = darkness * (0.45 + l * 0.35);
    const g = x.createLinearGradient(0, 80, 0, 384); g.addColorStop(0, `rgba(31,27,23,${a})`); g.addColorStop(0.7, `rgba(31,27,23,${a * 0.25})`); g.addColorStop(1, "rgba(31,27,23,0)");
    x.fillStyle = g; x.beginPath(); x.moveTo(0, 384);
    let y = base; for (let px = 0; px <= 1024; px += 8) { y += (Math.random() - 0.5) * 26 + Math.sin(px / (90 + l * 40)) * 6; y = Math.max(70 + l * 40, Math.min(330, y)); x.lineTo(px, y); }
    x.lineTo(1024, 384); x.closePath(); x.fill();
  }
  const fade = x.createLinearGradient(0, 0, 0, 384); fade.addColorStop(0.6, "rgba(238,231,218,0)"); fade.addColorStop(1, "rgba(238,231,218,1)");
  x.globalCompositeOperation = "destination-out"; x.fillStyle = fade; x.fillRect(0, 0, 1024, 384);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function applyTheme(key) {
  theme = THEMES[key]; setPalette(); io.els.root.dataset.theme = key; io.els.root.style.background = "#" + new THREE.Color(theme.clear).getHexString();
  renderer.setClearColor(theme.clear, 1); scene.fog.color.setHex(theme.clear); scene.fog.density = theme.fog;
  bloom.enabled = theme.bloom[0] > 0; bloom.strength = theme.bloom[0]; bloom.threshold = theme.bloom[1];
  stars.visible = theme.stars; ambientL.intensity = theme.ambient; hemiL.intensity = theme.hemi; key_.intensity = theme.solid ? 60 : 120;
  gradeRings.forEach((r) => r.material.color.setHex(theme.ring));
  Object.values(nodes).forEach(paintNode); refreshEdges();
  holoOuter.material.color.setHex(theme.ach); holoInner.material.emissive.setHex(theme.ach); holoRing.material.color.setHex(theme.accent);
  if (extra) { if (extra.userData.sun) { camera.remove(extra.userData.sun); extra.userData.sun.traverse((o) => { o.material?.map?.dispose(); o.material?.dispose(); }); } extra.parent.remove(extra); extra.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); extra = null; }
  if (theme.extra === "synth") {
    extra = new THREE.Group();
    const grid = new THREE.GridHelper(240, 60, 0xFF2E97, 0x7B2FF7); grid.position.y = -11; grid.material.transparent = true; grid.material.opacity = 0.4; extra.add(grid);
    const sunS = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTexture(), color: 0x8A5A8A, transparent: true, opacity: 0.85, fog: false, depthWrite: false, toneMapped: true })); sunS.position.set(0, -16, -140); sunS.scale.setScalar(48); sunS.renderOrder = -1;
    const holder = new THREE.Group(); holder.add(sunS); camera.add(holder); extra.userData.sun = holder; scene.add(extra);
  } else if (theme.extra === "ink") {
    extra = new THREE.Group(); const holder = new THREE.Group();
    const far = new THREE.Sprite(new THREE.SpriteMaterial({ map: inkMountains(0.32, 3), transparent: true, fog: false, depthWrite: false })); far.position.set(0, 4, -170); far.scale.set(300, 110, 1); holder.add(far);
    const near = new THREE.Sprite(new THREE.SpriteMaterial({ map: inkMountains(0.62, 2), transparent: true, fog: false, depthWrite: false })); near.position.set(-20, -14, -140); near.scale.set(260, 90, 1); holder.add(near);
    const sunInk = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xB8321E, map: haloTex, transparent: true, opacity: 0.55, fog: false, depthWrite: false })); sunInk.position.set(50, 32, -175); sunInk.scale.setScalar(22); holder.add(sunInk);
    camera.add(holder); extra.userData.sun = holder;
    const N = reduce ? 0 : 90, pos = new Float32Array(N * 3); for (let i = 0; i < N; i++) pos.set([(Math.random() - 0.5) * 40, Math.random() * 24 - 6, (Math.random() - 0.5) * 40], i * 3);
    const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const petals = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xE89AA6, size: 0.28, transparent: true, opacity: 0.85, map: haloTex, depthWrite: false })); extra.add(petals); extra.userData.petals = pg;
    scene.add(extra);
  } else if (theme.extra === "paper") {
    extra = new THREE.Group();
    const grid = new THREE.GridHelper(240, 48, 0xC9D1E3, 0xDDE2EE); grid.position.y = -11; extra.add(grid); scene.add(extra);
  }
}
function achieve(small, title) {
  holoOuter.visible = holoInner.visible = holoRing.visible = !theme.ink; sealMesh.visible = !!theme.ink;
  holo.visible = true; holo.position.copy(controls.target); holo.scale.setScalar(0.01);
  tween(2.4, (t) => {
    const s = t < 0.25 ? ease(t / 0.25) : t > 0.8 ? 1 - ease((t - 0.8) / 0.2) : 1; holo.scale.setScalar(Math.max(0.01, s * 1.3));
    sealMesh.lookAt(camera.position); sealMesh.rotateZ(-0.08);
    holoOuter.rotation.y += 0.03; holoOuter.rotation.x += 0.01; holoInner.rotation.y -= 0.05; holoRing.rotation.x = Math.PI / 2 + Math.sin(t * 6) * 0.3; holoRing.scale.setScalar(1 + t * 0.4);
  }, () => (holo.visible = false));
  shockwave(controls.target.clone(), theme.ach); toast(small, title);
}

/* ---------- Schleife ---------- */
function resize() { const w = canvas.clientWidth, h = canvas.clientHeight; renderer.setSize(w, h, false); composer.setSize(w, h); bloom.setSize(w, h); camera.aspect = w / h; camera.fov = w < h ? 62 : 45; camera.updateProjectionMatrix(); }
window.addEventListener("resize", resize); resize();
const clock = new THREE.Clock(), tmp = new THREE.Vector3();
function loop() {
  if (stopped) return;
  const dt = Math.min(clock.getDelta(), 0.05), time = clock.elapsedTime;
  for (let i = tweens.length - 1; i >= 0; i--) { const w = tweens[i]; w.t += dt; const k = Math.min(1, w.t / w.dur); w.fn(k); if (k >= 1) { tweens.splice(i, 1); w.done && w.done(); } }
  controls.target.lerp(focusTarget, 0.03); controls.update();
  Object.values(nodes).forEach((g, i) => {
    const d = g.userData;
    if (d.orbit) { d.orbit.rotation.x = time * 1.3; d.orbit.rotation.y = time * 0.9; d.halo.scale.setScalar(3.2 + Math.sin(time * 3) * 0.4); }
    if (!reduce) g.position.y += Math.sin(time * 0.8 + i) * 0.0015;
    tmp.copy(g.position); tmp.y -= 0.9; const s = screenOf(tmp); const vis = tmp.clone().project(camera).z < 1;
    d.label.style.transform = `translate(${s.x - d.label.offsetWidth / 2}px, ${s.y}px)`; d.label.style.visibility = vis ? "visible" : "hidden";
  });
  edges.forEach((e) => e.pulses.forEach((p) => { if (p.m.visible) p.m.position.copy(e.curve.getPoint((time * 0.35 + p.off) % 1)); }));
  if (extra?.userData.petals && !reduce) { const a = extra.userData.petals.attributes.position; for (let i = 0; i < a.count; i++) { a.array[i * 3 + 1] -= dt * 0.8; a.array[i * 3] += Math.sin(time + i) * dt * 0.6; if (a.array[i * 3 + 1] < -8) a.array[i * 3 + 1] = 18; } a.needsUpdate = true; }
  gradeLabels.forEach((gl) => { const s = screenOf(gl.userData); gl.style.transform = `translate(${s.x}px, ${s.y}px)`; });
  composer.render();
  raf = requestAnimationFrame(loop);
}
applyTheme(THEMES[io.style] ? io.style : io.style === "tusche" ? "ink" : "neon");
if (!io.nodes.length) tutor(io.text.tutor, io.text.empty);
else if (current) tutor(io.text.tutor, io.text.current(current.userData.name));
loop();
return {
  dispose() {
    stopped = true; cancelAnimationFrame(raf);
    window.removeEventListener("resize", resize);
    controls.dispose(); labelBox.textContent = "";
    scene.traverse((o) => { o.geometry?.dispose(); const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; ms.forEach((m) => { m.map?.dispose(); m.dispose(); }); });
    composer.dispose?.(); renderer.dispose();
  },
  setStyle: (k) => { const kk = k === "tusche" ? "ink" : k; if (THEMES[kk]) applyTheme(kk); },
  cheer, comfort, achieve, say: (html) => tutor(io.text.tutor, html),
};

}
