import { applyGlassTheme, glassTheme } from "../ui/glassTheme";
// Altersstufen und Stile der Oberfläche. Gleiche Regeln wie server/lernself/themes.py (dort getestet).
import { load, save } from "./storage";

export type Stage = 1 | 2 | 3;
export type Buddy = "animal" | "teacher" | "orb";
export interface ThemeInfo {
  stage: Stage;
  style: string;
  styles: string[];
  buddy: Buddy;
}

export const STYLES: Record<Stage, string[]> = {
  1: ["insel", "meer", "weltall"],
  2: ["inseln", "sterne", "eis"],
  3: ["neon", "hell", "synth", "tusche"],
};
export const BUDDIES: Record<Stage, Buddy> = { 1: "animal", 2: "teacher", 3: "orb" };

export function stageForGrade(grade: number): Stage {
  return grade <= 3 ? 1 : grade <= 6 ? 2 : 3;
}

export function defaultStyle(grade: number): string {
  return STYLES[stageForGrade(grade)][0];
}

export function resolveStyle(grade: number, chosen?: string | null): string {
  return chosen && STYLES[stageForGrade(grade)].includes(chosen) ? chosen : defaultStyle(grade);
}

export function themeFor(grade: number, chosen?: string | null): ThemeInfo {
  const stage = stageForGrade(grade);
  return { stage, style: resolveStyle(grade, chosen), styles: [...STYLES[stage]], buddy: BUDDIES[stage] };
}

/** Stufe und Stil als Attribute am Wurzelelement; die Farben und Formen kommen aus themes.css. */
export function applyTheme(t: Pick<ThemeInfo, "stage" | "style"> | null, root: HTMLElement = document.documentElement): void {
  applyGlassTheme(glassTheme(t?.stage, t?.style), root);
  if (!t) {
    delete root.dataset.stage;
    delete root.dataset.style;
    return;
  }
  root.dataset.stage = String(t.stage);
  root.dataset.style = t.style;
}

const K_CHILD_THEMES = "ls.childThemes";

export function childThemes(): Record<string, Pick<ThemeInfo, "stage" | "style">> {
  try {
    const v = JSON.parse(load(K_CHILD_THEMES) || "{}") as Record<string, Pick<ThemeInfo, "stage" | "style">>;
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

export function rememberChildTheme(cid: string, t: Pick<ThemeInfo, "stage" | "style"> | undefined): void {
  if (!t || !STYLES[t.stage]?.includes(t.style)) return;
  const map = childThemes();
  if (map[cid]?.stage === t.stage && map[cid]?.style === t.style) return;
  map[cid] = { stage: t.stage, style: t.style };
  save(K_CHILD_THEMES, JSON.stringify(map));
  listeners.forEach((f) => f());
}

const listeners = new Set<() => void>();
/** Für useSyncExternalStore: meldet, wenn sich gemerkte Stile ändern. */
export function onChildThemesChange(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}
