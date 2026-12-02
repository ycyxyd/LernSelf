import { describe, expect, it } from "vitest";
import { refractionOn } from "./refraction";

const strong = { reducedMotion: false, saveData: false, deviceMemory: 8, cores: 8, webgl: true };

describe("refractionOn", () => {
  it("bricht auf starken Geräten", () => expect(refractionOn(strong)).toBe(true));
  it("nur Milchglas bei wenig Speicher", () => expect(refractionOn({ ...strong, deviceMemory: 2 })).toBe(false));
  it("nur Milchglas bei wenigen Kernen", () => expect(refractionOn({ ...strong, cores: 2 })).toBe(false));
  it("nur Milchglas im Datensparmodus", () => expect(refractionOn({ ...strong, saveData: true })).toBe(false));
  it("ohne WebGL keine Brechung", () => expect(refractionOn({ ...strong, webgl: false })).toBe(false));
  it("Safari ohne Angaben bricht", () => expect(refractionOn({ ...strong, deviceMemory: undefined, cores: undefined })).toBe(true));
  it("Testschalter", () => {
    expect(refractionOn(strong, "?glass=flat")).toBe(false);
    expect(refractionOn({ ...strong, cores: 2 }, "?glass=bend")).toBe(true);
  });
});
