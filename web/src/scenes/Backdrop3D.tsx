import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { SceneConfig } from "./config";

/** Ruhiger 3D-Hintergrund. Wird nur geladen, wenn decide3D es erlaubt (siehe SceneBackdrop). */
export default function Backdrop3D({ config, animate = true }: { config: SceneConfig; animate?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    camera.position.z = 14;
    scene.add(new THREE.AmbientLight(0xffffff, 1.1));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(4, 6, 8);
    scene.add(sun);

    const group = new THREE.Group();
    scene.add(group);
    const disposables: { dispose(): void }[] = [];
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const pick = () => config.colors[Math.floor(Math.random() * config.colors.length)];
    const movers: { m: THREE.Object3D; ph: number; sp: number }[] = [];

    if (config.kind === "floaters") {
      const geos = [new THREE.IcosahedronGeometry(0.5, 1), new THREE.SphereGeometry(0.45, 20, 14), new THREE.TorusGeometry(0.4, 0.14, 10, 24)];
      disposables.push(...geos);
      for (let i = 0; i < config.count; i++) {
        const mat = new THREE.MeshStandardMaterial({ color: pick(), roughness: 0.55, metalness: 0.05, flatShading: i % 3 === 0 });
        disposables.push(mat);
        const m = new THREE.Mesh(geos[i % geos.length], mat);
        m.position.set(rnd(-11, 11), rnd(-7, 7), rnd(-6, 2));
        m.scale.setScalar(rnd(0.6, 1.8));
        group.add(m);
        movers.push({ m, ph: rnd(0, 6.28), sp: rnd(0.5, 1.2) });
      }
    } else if (config.kind === "stars") {
      const pos = new Float32Array(config.count * 3);
      const col = new Float32Array(config.count * 3);
      const c = new THREE.Color();
      for (let i = 0; i < config.count; i++) {
        pos.set([rnd(-16, 16), rnd(-10, 10), rnd(-14, 4)], i * 3);
        c.setHex(pick());
        col.set([c.r, c.g, c.b], i * 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setAttribute("color", new THREE.BufferAttribute(col, 3));
      const mat = new THREE.PointsMaterial({ size: 0.12, vertexColors: true, transparent: true, opacity: 0.9, sizeAttenuation: true });
      disposables.push(g, mat);
      group.add(new THREE.Points(g, mat));
    } else {
      const n = config.count;
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < n; i++) pts.push(new THREE.Vector3(rnd(-12, 12), rnd(-7, 7), rnd(-5, 1)));
      const pg = new THREE.BufferGeometry().setFromPoints(pts);
      const pm = new THREE.PointsMaterial({ size: 0.16, color: config.colors[0], transparent: true, opacity: 0.9 });
      group.add(new THREE.Points(pg, pm));
      const seg: THREE.Vector3[] = [];
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (pts[i].distanceTo(pts[j]) < 3.2) seg.push(pts[i], pts[j]);
      const lg = new THREE.BufferGeometry().setFromPoints(seg);
      const lm = new THREE.LineBasicMaterial({ color: config.colors[1] ?? config.colors[0], transparent: true, opacity: 0.35 });
      group.add(new THREE.LineSegments(lg, lm));
      disposables.push(pg, pm, lg, lm);
    }

    const resize = () => {
      const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (!animate) renderer.render(scene, camera);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let raf = 0, last = performance.now(), t = 0, running = true;
    const tick = (now: number) => {
      if (!running) return;
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      t += dt * config.speed;
      group.rotation.y = Math.sin(t * 0.4) * 0.12;
      for (const o of movers) {
        o.m.position.y += Math.sin(t * 2 * o.sp + o.ph) * 0.004;
        o.m.rotation.x += dt * 0.2 * o.sp;
        o.m.rotation.y += dt * 0.3 * o.sp;
      }
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    if (animate) raf = requestAnimationFrame(tick);
    else renderer.render(scene, camera);
    const onVis = () => {
      if (!animate) return;
      if (document.visibilityState === "hidden") { running = false; cancelAnimationFrame(raf); }
      else if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(tick); }
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVis);
      ro.disconnect();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, [config, animate]);

  return <canvas ref={ref} className="backdrop3d" aria-hidden="true" data-testid="backdrop3d" data-glisse-backdrop="" data-animate={animate ? "1" : "0"} style={config.alpha !== undefined ? { opacity: config.alpha } : undefined} />;
}
