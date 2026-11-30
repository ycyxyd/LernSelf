import { Flower2, Medal, Sparkles, TrendingUp } from "lucide-react";
import { t, useLang, type Key } from "../i18n";
import type { RewardView } from "../lib/rewardText";
import type { ThemeInfo } from "../lib/theme";
import { Buddy } from "./Buddy";

export function RewardBanner({ view, buddy }: { view: RewardView; buddy: ThemeInfo["buddy"] | undefined }) {
  useLang();
  const note: Key = view.mood === "cheer" ? "reward.cheer" : view.mood === "comfort" ? "reward.comfort" : "reward.idle";
  return (
    <section className={`reward mood-${view.mood}`} aria-live="polite">
      <Buddy kind={buddy ?? "animal"} mood={view.mood} size={72} label={t("reward.buddy")} />
      <div className="stack tight">
        <span className="head">{t(note)}</span>
        <span className="row reward-chips">
          {view.xp > 0 && <span className="chip good"><Sparkles size={14} aria-hidden="true" /> {t("reward.xp", { n: view.xp })}</span>}
          {view.flower && <span className="chip good"><Flower2 size={14} aria-hidden="true" /> {t("reward.flower")}</span>}
          {view.levelUp && <span className="chip good"><TrendingUp size={14} aria-hidden="true" /> {t("reward.level", { n: view.levelUp })}</span>}
          {view.medals.map((m) => (
            <span key={m} className="chip good"><Medal size={14} aria-hidden="true" /> {t(`medal.${m}` as Key)}</span>
          ))}
        </span>
      </div>
    </section>
  );
}
