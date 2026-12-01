// Meldet, ob gerade eine 3D-Lernwelt den ganzen Bildschirm füllt. Dann braucht es keinen zweiten 3D-Hintergrund.
let active = false;
const subs = new Set<() => void>();
export function setWorldActive(v: boolean) {
  if (active === v) return;
  active = v;
  subs.forEach((f) => f());
}
export function worldActive(): boolean {
  return active;
}
export function onWorldActive(f: () => void): () => void {
  subs.add(f);
  return () => subs.delete(f);
}
