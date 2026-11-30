import { describe, expect, it } from "vitest";
import { childIdFromPath, PUBLIC_PATHS, titleKeyFor } from "./routes";

describe("titleKeyFor", () => {
  it.each([
    ["/learn/abc", "nav.today"],
    ["/learn/abc/", "nav.today"],
    ["/learn/abc/courses/math/3", "nav.courses"],
    ["/learn/abc/practice/t1", "nav.courses"],
    ["/learn/abc/diagnose/d1", "nav.test"],
    ["/learn/abc/words/session", "nav.words"],
    ["/learn/abc/me", "nav.me"],
    ["/learn/abc/membership", "membership.title"],
    ["/privacy", "footer.privacy"],
    ["/imprint", "footer.imprint"],
    ["/parent/child/x", "parent.center"],
  ])("%s", (p, key) => expect(titleKeyFor(p)).toBe(key));
  it("kennt unbekannte Adressen nicht", () => expect(titleKeyFor("/gibtsnicht")).toBeNull());
});

describe("childIdFromPath", () => {
  it("liest die Kind-ID", () => expect(childIdFromPath("/learn/k1/me")).toBe("k1"));
  it("ist leer außerhalb des Kinderbereichs", () => expect(childIdFromPath("/parent/child/k1")).toBeNull());
});

describe("PUBLIC_PATHS", () => {
  it("enthält Impressum und Datenschutz", () => {
    expect(PUBLIC_PATHS).toContain("/imprint");
    expect(PUBLIC_PATHS).toContain("/privacy");
  });
});
