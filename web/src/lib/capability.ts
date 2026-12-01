/** Entscheidet, ob ein 3D-Hintergrund geladen wird. Reine Funktion, damit sie ohne Browser testbar ist. */
export interface Env {
  reducedMotion: boolean;
  saveData: boolean;
  deviceMemory?: number;      // GB, nur Chromium
  cores?: number;
  webgl: boolean;
  hidden?: boolean;
}

/** Bei reduzierter Bewegung bleibt die Szene sichtbar, steht aber still (animate = false). */
export type Decision = { use3D: true; animate: boolean } | { use3D: false; reason: "save-data" | "low-end" | "no-webgl" | "hidden" };

export function decide3D(e: Env): Decision {
  if (e.saveData) return { use3D: false, reason: "save-data" };
  if (e.hidden) return { use3D: false, reason: "hidden" };
  if (!e.webgl) return { use3D: false, reason: "no-webgl" };
  if ((e.deviceMemory !== undefined && e.deviceMemory < 2) || (e.cores !== undefined && e.cores < 2)) return { use3D: false, reason: "low-end" };
  return { use3D: true, animate: !e.reducedMotion };
}

export function hasWebGL(doc: Document = document): boolean {
  try {
    const c = doc.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export function readEnv(win: Window = window): Env {
  const nav = win.navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return {
    reducedMotion: !!win.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
    saveData: !!nav.connection?.saveData,
    deviceMemory: nav.deviceMemory,
    cores: nav.hardwareConcurrency,
    webgl: hasWebGL(win.document),
    hidden: win.document.visibilityState === "hidden",
  };
}
