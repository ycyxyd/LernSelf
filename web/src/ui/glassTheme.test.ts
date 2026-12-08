// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { STYLES } from "../lib/theme";
import { applyGlassTheme, glassTheme, NEUTRAL } from "./glassTheme";

describe("glassTheme", () => {
  it("ohne Kind neutral (Eltern, Start)", () => {
    expect(glassTheme(null, null)).toBe(NEUTRAL);
    expect(glassTheme(2, "gibtsnicht")).toBe(NEUTRAL);
  });
  it("jeder Stil jeder Stufe hat eigene Glasfarben", () => {
    for (const [stage, styles] of Object.entries(STYLES))
      for (const s of styles) expect(glassTheme(Number(stage), s)).not.toBe(NEUTRAL);
  });
  it("dunkle Stile schalten Glisse auf dunkel", () => {
    expect(glassTheme(1, "weltall").scheme).toBe("dark");
    expect(glassTheme(3, "neon").scheme).toBe("dark");
    expect(glassTheme(2, "inseln").scheme).toBe("light");
  });
  it("Stufe 1 hat dickeres Glas", () => expect(glassTheme(1, "insel").vars["--lg-blur"]).toBe("18px"));
  it("Tusche ohne Farbaufspaltung", () => expect(glassTheme(3, "tusche").vars["--lg-glass-dispersion"]).toBe("0"));
  it("setzt und entfernt Variablen am Wurzelelement", () => {
    const el = document.createElement("div");
    applyGlassTheme(glassTheme(3, "tusche"), el);
    expect(el.style.getPropertyValue("--lg-glass")).toContain("250");
    expect(el.getAttribute("data-theme")).toBe("light");
    applyGlassTheme(glassTheme(3, "neon"), el);
    expect(el.style.getPropertyValue("--lg-glass")).toBe("");
    expect(el.getAttribute("data-theme")).toBe("dark");
  });
});
