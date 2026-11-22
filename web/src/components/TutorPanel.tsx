import { Lightbulb, Send, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { t, useLang } from "../i18n";
import { streamTutor, type TutorAsk } from "../lib/api";
import { ReportButton } from "./ReportButton";

interface Msg {
  role: "tutor" | "child";
  text: string;
  kind?: "blocked" | "notice";
}

interface Props {
  cid: string;
  topicId: string;
  topicName: string;
  /** erste Anfrage beim Öffnen (Erklärung oder Tipp) */
  start?: Omit<TutorAsk, "topicId"> | null;
  questionId?: string;
  onClose: () => void;
}

const QUICK = ["tutor.quick1", "tutor.quick2", "tutor.quick3"] as const;

export function TutorPanel({ cid, topicId, topicName, start, questionId, onClose }: Props) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const bodyRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const startedRef = useRef(false);
  useLang();

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight });
  }, [msgs]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const ask = useCallback(
    async (req: Omit<TutorAsk, "topicId">, childText?: string) => {
      setErr("");
      setBusy(true);
      const history = msgs.filter((m) => !m.kind).slice(-6).map((m) => ({ role: m.role, content: m.text }));
      setMsgs((m) => [...m, ...(childText ? [{ role: "child" as const, text: childText }] : []), { role: "tutor", text: "" }]);
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      try {
        await streamTutor(
          cid,
          { ...req, topicId, questionId: req.questionId ?? questionId, history },
          (ev) => {
            if (ev.type === "delta" || ev.type === "notice" || ev.type === "blocked") {
              setMsgs((m) => {
                const copy = m.slice();
                const last = copy[copy.length - 1];
                copy[copy.length - 1] = {
                  ...last,
                  text: last.text + (ev.text ?? ""),
                  kind: ev.type === "blocked" ? "blocked" : last.kind,
                };
                return copy;
              });
            }
          },
          ctrl.signal,
        );
      } catch (e) {
        setErr((e as Error).message);
        setMsgs((m) => (m.length && m[m.length - 1].role === "tutor" && !m[m.length - 1].text ? m.slice(0, -1) : m));
      } finally {
        setBusy(false);
      }
    },
    [cid, topicId, questionId, msgs],
  );

  useEffect(() => {
    if (start && !startedRef.current) {
      startedRef.current = true;
      void ask(start);
    }
  }, [start, ask]);

  function send(text: string) {
    const t = text.trim();
    if (!t || busy) return;
    setInput("");
    void ask({ mode: "chat", message: t.slice(0, 400) }, t);
  }

  return (
    <>
      <div className="backdrop light" onClick={onClose} />
      <section className="tutor-sheet" role="dialog" aria-label={t("tutor.name")}>
        <div className="tutor-head">
          <span className="icon-box accent">
            <Lightbulb size={20} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div className="grow">
            <b>{t("tutor.name")}</b>
            <div className="xsmall muted ellipsis">{topicName}</div>
          </div>
          <button className="btn icon ghost" onClick={onClose} aria-label={t("common.close")}>
            <X size={20} />
          </button>
        </div>
        <div className="tutor-body" ref={bodyRef} aria-live="polite">
          {msgs.length === 0 && (
            <div className="bubble tutor">{t("tutor.welcome", { topic: topicName })}</div>
          )}
          {msgs.map((m, i) => {
            const typing = busy && i === msgs.length - 1 && m.role === "tutor";
            return (
              <div key={i} className={`bubble-wrap ${m.role}`}>
                <div className={`bubble ${m.role} ${m.kind === "blocked" ? "blocked" : ""} ${typing ? "typing" : ""}`}>
                  {m.text}
                </div>
                {m.role === "tutor" && !m.kind && !typing && m.text && (
                  <ReportButton cid={cid} kind="tutor" refId={topicId}
                    excerpt={`${msgs[i - 1]?.role === "child" ? `[child] ${msgs[i - 1].text}\n` : ""}[tutor] ${m.text}`} />
                )}
              </div>
            );
          })}
          {err && <div className="notice bad">{err}</div>}
        </div>
        <div className="quick">
          {QUICK.map((q) => (
            <button key={q} disabled={busy} onClick={() => send(t(q))}>
              {t(q)}
            </button>
          ))}
        </div>
        <form
          className="tutor-input"
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
        >
          <label className="sr-only" htmlFor="tutor-in">
            {t("tutor.inputLabel")}
          </label>
          <input id="tutor-in" className="input" value={input} maxLength={400} placeholder={t("tutor.placeholder")}
            onChange={(e) => setInput(e.target.value)} autoComplete="off" />
          <button className="btn primary icon" disabled={busy || !input.trim()} aria-label={t("tutor.send")}>
            <Send size={18} />
          </button>
        </form>
        <p className="xsmall muted center" style={{ padding: "0 16px 10px" }}>
          {t("tutor.disclaimer")}
        </p>
      </section>
    </>
  );
}
