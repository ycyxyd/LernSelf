import { describe, expect, it } from "vitest";
import { decide3D, type Env } from "./capability";

const ok: Env = { reducedMotion: false, saveData: false, webgl: true, deviceMemory: 8, cores: 8 };

describe("decide3D", () => {
  it("nutzt 3D auf einem normalen Gerät", () => expect(decide3D(ok)).toEqual({ use3D: true }));
  it("verzichtet bei reduzierter Bewegung", () => expect(decide3D({ ...ok, reducedMotion: true })).toEqual({ use3D: false, reason: "reduced-motion" }));
  it("verzichtet bei Datensparmodus", () => expect(decide3D({ ...ok, saveData: true })).toEqual({ use3D: false, reason: "save-data" }));
  it("verzichtet ohne WebGL", () => expect(decide3D({ ...ok, webgl: false })).toEqual({ use3D: false, reason: "no-webgl" }));
  it("verzichtet auf schwachen Geräten", () => {
    expect(decide3D({ ...ok, deviceMemory: 1 })).toEqual({ use3D: false, reason: "low-end" });
    expect(decide3D({ ...ok, cores: 1 })).toEqual({ use3D: false, reason: "low-end" });
  });
  it("kennt Geräte ohne Angaben zu Speicher und Kernen", () => expect(decide3D({ ...ok, deviceMemory: undefined, cores: undefined })).toEqual({ use3D: true }));
  it("Bewegung reduzieren hat Vorrang", () => expect(decide3D({ ...ok, reducedMotion: true, webgl: false })).toEqual({ use3D: false, reason: "reduced-motion" }));
  it("verzichtet im Hintergrund-Tab", () => expect(decide3D({ ...ok, hidden: true })).toEqual({ use3D: false, reason: "hidden" }));
});
