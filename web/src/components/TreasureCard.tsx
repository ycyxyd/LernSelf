import { Flower2, Medal } from "lucide-react";
import { t, useLang, type Key } from "../i18n";
import { api } from "../lib/api";
import { ErrorBox, Loading, useLoad } from "./ui";

/** Schätze: Level, Blumen und Medaillen mit Fortschritt. Alle Zahlen kommen vom Server. */
export function TreasureCard({ cid }: { cid: string }) {
  useLang();
  const r = useLoad(() => api.rewards(cid), [cid]);
  if (r.error) return <ErrorBox error={r.error} />;
  if (!r.data) return <Loading />;
  const d = r.data;
  const pct = Math.round((d.levelProgress.into / Math.max(1, d.levelProgress.span)) * 100);
  return (
    <section className="card stack" aria-label={t("treasure.title")}>
      <h2>{t("treasure.title")}</h2>
      <div className="row between">
        <span>{t("treasure.level", { n: d.level })}</span>
        <span className="row" style={{ gap: 6 }}><Flower2 size={16} aria-hidden="true" /> {d.flowers}</span>
      </div>
      <div className="xpbar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={t("treasure.xp")}>
        <span style={{ width: `${pct}%` }} />
      </div>
      <ul className="medals">
        {d.medals.map((m) => (
          <li key={m.id} className={m.earned ? "earned" : "locked"} data-medal={m.id}>
            <Medal size={20} aria-hidden="true" />
            <span>{t(`medal.${m.id}` as Key)}</span>
            <span className="small soft">{m.earned ? t("treasure.got") : `${m.progress.have}/${m.progress.need}`}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
