import { Flag } from "lucide-react";
import { useState } from "react";
import { t, useLang } from "../i18n";
import { api } from "../lib/api";
import type { ReportKind, ReportReason } from "../lib/types";

const REASONS: ReportReason[] = ["wrong", "inappropriate", "unclear", "other"];

interface Props {
  cid: string;
  kind: ReportKind;
  /** Thema, Aufgabe oder Lernpfad, auf den sich die Meldung bezieht */
  refId?: string;
  /** gemeldeter Text (wird gekürzt) */
  excerpt?: string;
  label?: string;
}

/** Inhalte melden, ohne die App zu verlassen (KI-Antworten, KI-Aufgaben, Fehler in Aufgaben). */
export function ReportButton({ cid, kind, refId, excerpt, label }: Props) {
  useLang();
  const [state, setState] = useState<"idle" | "choose" | "sending" | "done" | "failed">("idle");

  async function send(reason: ReportReason) {
    setState("sending");
    try {
      await api.flag(cid, { kind, ref: refId ?? "", reason, excerpt: (excerpt ?? "").slice(0, 2000) });
      setState("done");
    } catch {
      setState("failed");
    }
  }

  if (state === "done") return <span className="report-note" role="status">{t("report.thanks")}</span>;
  if (state === "choose" || state === "sending")
    return (
      <div className="report-box" role="group" aria-label={t("report.why")}>
        <span className="xsmall soft">{t("report.why")}</span>
        <div className="report-reasons">
          {REASONS.map((r) => (
            <button key={r} type="button" className="chip-btn" disabled={state === "sending"} onClick={() => void send(r)}>
              {t(`report.${r}` as const)}
            </button>
          ))}
          <button type="button" className="chip-btn ghost" onClick={() => setState("idle")}>
            {t("common.cancel")}
          </button>
        </div>
      </div>
    );
  return (
    <button type="button" className="report-link" onClick={() => setState("choose")}>
      <Flag size={13} aria-hidden="true" /> {label ?? t("report.button")}
      {state === "failed" && <span className="bad"> · {t("report.failed")}</span>}
    </button>
  );
}
