import type { RewardSummary } from "./types";

export type Mood = "idle" | "cheer" | "comfort";

export interface RewardView {
  mood: Mood;
  xp: number;
  flower: boolean;
  levelUp: number | null;
  medals: string[];
}

/** Bereitet die Server-Belohnung für die Anzeige auf. Falsche Antworten bekommen Trost und trotzdem XP (Mühe zählt). */
export function rewardView(correct: boolean | null, r: RewardSummary | undefined): RewardView | null {
  if (!r) return null;
  return {
    mood: correct === true ? "cheer" : correct === false ? "comfort" : "idle",
    xp: r.gained,
    flower: r.flowerEarned,
    levelUp: r.levelUp ? r.level : null,
    medals: r.newMedals,
  };
}
