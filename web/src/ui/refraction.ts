import type { Env } from "../lib/capability";

/**
 * Ob Glas den Hintergrund bricht. Brechung kostet in Chromium am meisten; auf schwachen Geräten
 * bleibt nur Milchglas und Lichtkante (data-glisse-refraction="off"). Zum Testen: ?glass=flat oder ?glass=bend.
 */
export function refractionOn(e: Env, query = ""): boolean {
  const q = new URLSearchParams(query).get("glass");
  if (q === "flat") return false;
  if (q === "bend") return true;
  if (e.saveData || !e.webgl) return false;
  if (e.deviceMemory !== undefined && e.deviceMemory < 4) return false;
  if (e.cores !== undefined && e.cores < 4) return false;
  return true;
}

export function applyRefraction(on: boolean, root: HTMLElement = document.documentElement) {
  root.setAttribute("data-glisse-refraction", on ? "on" : "off");
}
