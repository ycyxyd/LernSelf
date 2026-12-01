import { describe, expect, it } from "vitest";
import { STYLES } from "../lib/theme";
import { PARENT_SCENE, START_SCENE, sceneConfig } from "./config";

describe("sceneConfig", () => {
  it("hat für jeden Stil jeder Stufe eine eigene Szene", () => {
    for (const [stage, styles] of Object.entries(STYLES)) {
      for (const s of styles) {
        const c = sceneConfig(Number(stage) as 1 | 2 | 3, s);
        expect(c.colors.length).toBeGreaterThan(0);
        expect(c.count).toBeGreaterThan(0);
      }
    }
  });
  it("fällt bei unbekanntem Stil auf den Standard der Stufe zurück", () => {
    expect(sceneConfig(1, "x")).toBe(sceneConfig(1, "insel"));
    expect(sceneConfig(2, "x")).toBe(sceneConfig(2, "inseln"));
    expect(sceneConfig(3, "x")).toBe(sceneConfig(3, "neon"));
  });
  it("hält die Objektzahl klein genug für mobile Geräte", () => {
    for (const s of Object.values(STYLES).flat()) expect(sceneConfig(1, s).count).toBeLessThanOrEqual(300);
  });
  it("hat ruhige Szenen für Start und Elternbereich", () => {
    expect(START_SCENE.count).toBeGreaterThan(0);
    expect(PARENT_SCENE.alpha).toBeLessThan(1);
    expect(PARENT_SCENE.speed).toBeLessThan(START_SCENE.speed);
  });
});
