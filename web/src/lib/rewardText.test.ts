import { describe, expect, it } from "vitest";
import { rewardView } from "./rewardText";
import type { RewardSummary } from "./types";

const base: RewardSummary = {
  xp: 120, gained: 10, level: 2,
  levelProgress: { level: 2, xp: 120, floor: 100, ceil: 300, into: 20, span: 200 },
  levelUp: false, flowers: 1, flowerEarned: false, newMedals: [],
};

describe("rewardView", () => {
  it("jubelt bei richtiger Antwort", () => expect(rewardView(true, base)?.mood).toBe("cheer"));
  it("tröstet bei falscher Antwort und zeigt trotzdem XP", () => {
    const v = rewardView(false, { ...base, gained: 2 });
    expect(v?.mood).toBe("comfort");
    expect(v?.xp).toBe(2);
  });
  it("bleibt ruhig bei offener Aufgabe", () => expect(rewardView(null, base)?.mood).toBe("idle"));
  it("zeigt Levelaufstieg, Blume und Medaillen", () => {
    const v = rewardView(true, { ...base, levelUp: true, level: 3, flowerEarned: true, newMedals: ["bronze_bunny"] });
    expect(v).toMatchObject({ levelUp: 3, flower: true, medals: ["bronze_bunny"] });
  });
  it("liefert nichts ohne Belohnung", () => expect(rewardView(true, undefined)).toBeNull());
});
