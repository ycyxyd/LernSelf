// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { save } from "./storage";
import { applyTheme, childThemes, defaultStyle, rememberChildTheme, resolveStyle, stageForGrade, STYLES, themeFor } from "./theme";

describe("Stufe und Stil", () => {
  it.each([[1, 1], [3, 1], [4, 2], [6, 2], [7, 3], [13, 3]])("Klasse %i gehört zu Stufe %i", (g, s) => {
    expect(stageForGrade(g)).toBe(s);
  });
  it.each([[1, "insel"], [4, "inseln"], [7, "neon"]])("Standardstil Klasse %i ist %s", (g, s) => {
    expect(defaultStyle(g)).toBe(s);
  });
  it("behält einen passenden Stil", () => {
    expect(resolveStyle(2, "weltall")).toBe("weltall");
    expect(resolveStyle(9, "tusche")).toBe("tusche");
  });
  it("fällt bei Stil aus anderer Stufe oder Unsinn auf den Standard zurück", () => {
    expect(resolveStyle(4, "weltall")).toBe("inseln");
    expect(resolveStyle(8, "eis")).toBe("neon");
    expect(resolveStyle(9, "gibtsnicht")).toBe("neon");
    expect(resolveStyle(9, null)).toBe("neon");
  });
  it("jede Stufe hat mindestens drei verschiedene Stile, Kennungen sind eindeutig", () => {
    const all = Object.values(STYLES).flat();
    expect(new Set(all).size).toBe(all.length);
    Object.values(STYLES).forEach((v) => expect(v.length).toBeGreaterThanOrEqual(3));
  });
  it("themeFor entspricht dem Server", () => {
    expect(themeFor(5, "eis")).toEqual({ stage: 2, style: "eis", styles: ["inseln", "sterne", "eis"], buddy: "teacher" });
  });
});

describe("Anwenden und Merken", () => {
  beforeEach(() => {
    localStorage.clear();
    save("ls.childThemes", null);
    document.documentElement.removeAttribute("data-stage");
    document.documentElement.removeAttribute("data-style");
  });
  it("setzt und entfernt die Attribute", () => {
    applyTheme({ stage: 2, style: "sterne" });
    expect(document.documentElement.dataset.stage).toBe("2");
    expect(document.documentElement.dataset.style).toBe("sterne");
    applyTheme(null);
    expect(document.documentElement.dataset.stage).toBeUndefined();
    expect(document.documentElement.dataset.style).toBeUndefined();
  });
  it("merkt sich den Stil je Kind", () => {
    rememberChildTheme("a", { stage: 1, style: "meer" });
    rememberChildTheme("b", { stage: 3, style: "hell" });
    expect(childThemes()).toEqual({ a: { stage: 1, style: "meer" }, b: { stage: 3, style: "hell" } });
  });
  it("ignoriert ungültige Werte", () => {
    rememberChildTheme("a", { stage: 1, style: "neon" });
    rememberChildTheme("b", undefined);
    expect(childThemes()).toEqual({});
  });
  it("übersteht kaputte Daten im Speicher", () => {
    localStorage.setItem("ls.childThemes", "{kaputt");
    expect(childThemes()).toEqual({});
  });
});
