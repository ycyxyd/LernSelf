import type { Stage } from "../lib/theme";

export type SceneKind = "floaters" | "stars" | "network";
export interface SceneConfig {
  kind: SceneKind;
  colors: number[];      // Farben der Objekte
  count: number;
  speed: number;
  fog: number;           // Nebelfarbe, passt zum Seitenhintergrund (Fläche bleibt durchsichtig)
  alpha?: number;        // Deckkraft der Zeichenfläche, Standard 1
}

const C: Record<string, SceneConfig> = {
  insel: { kind: "floaters", colors: [0xffc9a8, 0xa8e6cf, 0xffe28a, 0xb5d8ff], count: 14, speed: 0.6, fog: 0xfff4e6 },
  meer: { kind: "floaters", colors: [0x8fd3ff, 0x6ee7d8, 0xffffff, 0xffb6c9], count: 18, speed: 0.5, fog: 0xe3f6ff },
  weltall: { kind: "stars", colors: [0xffffff, 0xffe28a, 0xc3a8ff], count: 220, speed: 0.3, fog: 0x1b1450 },
  inseln: { kind: "floaters", colors: [0x7fc8a9, 0xf2c078, 0x8fb8de], count: 10, speed: 0.4, fog: 0xeef6ef },
  sterne: { kind: "stars", colors: [0xffffff, 0xaec6ff, 0xffd9a0], count: 260, speed: 0.25, fog: 0x0c1230 },
  eis: { kind: "floaters", colors: [0xd9f1ff, 0xa6d8f5, 0xffffff], count: 12, speed: 0.35, fog: 0xeaf7ff },
  neon: { kind: "network", colors: [0x34f5c5, 0x7c5cff], count: 70, speed: 0.2, fog: 0x070b14 },
  hell: { kind: "network", colors: [0x4f6bff, 0x9aa8d6], count: 55, speed: 0.15, fog: 0xf4f6fb },
  synth: { kind: "network", colors: [0xff4fd8, 0x4fd8ff], count: 60, speed: 0.2, fog: 0x1a0b2e },
  tusche: { kind: "floaters", colors: [0x2b2b2b, 0x6b6b6b, 0xb23a2e], count: 9, speed: 0.2, fog: 0xf3efe6 },
};

/** Szenen ausserhalb des Kinderbereichs. Der Seitenhintergrund bleibt der neutrale Standard. */
export const START_SCENE: SceneConfig = { kind: "floaters", colors: [0xa8c4ff, 0xa8e6cf, 0xffe0a8, 0xffc4d6], count: 14, speed: 0.4, fog: 0xf6f7f9 };
export const PARENT_SCENE: SceneConfig = { kind: "network", colors: [0x4f6bff, 0x9aa8d6], count: 40, speed: 0.1, fog: 0xf6f7f9, alpha: 0.45 };

export function sceneConfig(stage: Stage, style: string): SceneConfig {
  const c = C[style];
  if (c) return c;
  return stage === 1 ? C.insel : stage === 2 ? C.inseln : C.neon;
}

export const SCENE_STYLES = Object.keys(C);
