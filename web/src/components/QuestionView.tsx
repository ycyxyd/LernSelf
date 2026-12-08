import { Delete } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { t, useLang } from "../i18n";
import { api } from "../lib/api";
import type { Question, Reveal } from "../lib/types";
import { Figure } from "./Figure";

export interface SubmitPayload {
  answer?: string;
  skip?: boolean;
  selfCorrect?: boolean;
}

interface Props {
  cid: string;
  question: Question;
  /** schon bewertet: richtig oder falsch anzeigen, keine Änderung mehr */
  checked?: { correct: boolean | null; reveal: Reveal } | null;
  busy?: boolean;
  onSubmit: (p: SubmitPayload) => void;
  allowSkip?: boolean;
}

const LEVEL_LABEL = { 1: "q.level1", 2: "q.level2", 3: "q.level3" } as const;
const NUM_PART = /^[+-]?\d+([.,]\d+)?(\/\d+([.,]\d+)?)?%?$/;
// Deutsch: Dezimalkomma, mehrere Zahlen mit Semikolon. Sonst Dezimalpunkt und Komma.
const KEYS_DE = ["7", "8", "9", "⌫", "4", "5", "6", "/", "1", "2", "3", ",", "-", "0", ";", "C"];
const KEYS_INTL = ["7", "8", "9", "⌫", "4", "5", "6", "/", "1", "2", "3", ".", "-", "0", ",", "C"];

function coarsePointer(): boolean {
  try {
    return window.matchMedia("(pointer: coarse)").matches;
  } catch {
    return false;
  }
}

export function QuestionView({ cid, question, checked, busy, onSubmit, allowSkip = true }: Props) {
  const [choice, setChoice] = useState("");
  const [text, setText] = useState("");
  const [hint, setHint] = useState("");
  const [selfReveal, setSelfReveal] = useState<Reveal | null>(null);
  const [revealErr, setRevealErr] = useState("");
  const touch = useMemo(coarsePointer, []);
  const inputRef = useRef<HTMLInputElement>(null);
  const done = !!checked;
  const lang = useLang();
  const keys = lang === "de" ? KEYS_DE : KEYS_INTL;

  useEffect(() => {
    if (!touch && (question.type === "numeric" || question.type === "short")) {
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [question.id, question.type, touch]);

  function submitText() {
    const v = text.trim();
    if (!v) return setHint(t("q.fillFirst"));
    if (question.type === "numeric") {
      const parts = v.split(/[;；、]+/).filter((p) => p.trim());
      if (!parts.every((p) => NUM_PART.test(p.replace(/\s/g, ""))) && !/\d/.test(v)) {
        return setHint(t("q.numbersOnly"));
      }
    }
    setHint("");
    onSubmit({ answer: v });
  }

  function press(k: string) {
    if (done) return;
    setHint("");
    if (k === "⌫") setText((t) => t.slice(0, -1));
    else if (k === "C") setText("");
    else setText((t) => (t + k).slice(0, 24));
  }

  async function showSelfAnswer() {
    setRevealErr("");
    try {
      setSelfReveal(await api.reveal(cid, question.id));
    } catch (e) {
      setRevealErr((e as Error).message);
    }
  }

  const inputState = done ? (checked?.correct ? "right" : "wrong") : "";

  return (
    <section className="qcard" data-qid={question.id} data-qtype={question.type} aria-label={t("q.aria")}>
      <div className="row">
        <span className="chip">{t(LEVEL_LABEL[question.level as 1 | 2 | 3] ?? "q.practice")}</span>
        {question.type === "self" && <span className="chip warn">{t("q.self")}</span>}
      </div>
      <p className="qprompt">{question.prompt}</p>
      {question.figure && <Figure svg={question.figure} />}

      {question.type === "choice" && (
        <div className="stack">
          <div className={`choices${question.choices?.some((c) => c.figure) ? " with-figures" : ""}`} role="radiogroup" aria-label={t("q.options")}>
            {(question.choices ?? []).map((c) => {
              const isAnswer = done && checked?.reveal.answer.toUpperCase() === c.key.toUpperCase();
              const isWrongPick = done && choice === c.key && !isAnswer;
              return (
                <button
                  key={c.key}
                  type="button"
                  role="radio"
                  aria-checked={choice === c.key}
                  className={`choice ${isAnswer ? "right" : ""} ${isWrongPick ? "wrong" : ""}`}
                  disabled={done || busy}
                  onClick={() => setChoice(c.key)}
                >
                  <span className="key">{c.key}</span>
                  {c.figure && <Figure svg={c.figure} label={question.hideChoiceText ? `${t("q.option")} ${c.key}` : c.text} />}
                  {!(question.hideChoiceText && c.figure) && <span>{c.text}</span>}
                </button>
              );
            })}
          </div>
          {!done && (
            <button className="btn primary lg block" disabled={!choice || busy} onClick={() => onSubmit({ answer: choice })}>
              {t("q.submit")}
            </button>
          )}
        </div>
      )}

      {(question.type === "numeric" || question.type === "short") && (
        <div className="stack">
          <div className="field">
            <label htmlFor={`ans-${question.id}`}>{t("q.answer")}</label>
            <div className="answer-row">
              <input
                id={`ans-${question.id}`}
                ref={inputRef}
                className={`answer-input ${inputState}`}
                value={text}
                placeholder={question.type === "numeric" ? t("q.placeholderNum") : t("q.placeholderText")}
                inputMode={question.type === "numeric" ? (touch ? "none" : "decimal") : "text"}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                readOnly={done}
                onChange={(e) => {
                  setHint("");
                  setText(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !done && !busy) submitText();
                }}
              />
              {question.percent && <span className="soft">%</span>}
            </div>
          </div>
          {question.type === "numeric" && !done && (
            <div className="keypad" aria-label={t("q.keypad")}>
              {keys.map((k) => (
                <button key={k} type="button" onClick={() => press(k)}
                  aria-label={k === "⌫" ? t("q.delete") : k === "C" ? t("q.clear") : k}>
                  {k === "⌫" ? <Delete size={20} aria-hidden="true" /> : k}
                </button>
              ))}
            </div>
          )}
          {hint && <div className="error">{hint}</div>}
          {!done && (
            <button className="btn primary lg block" disabled={busy} onClick={submitText}>
              {t("q.submit")}
            </button>
          )}
        </div>
      )}

      {question.type === "self" && !done && (
        <div className="stack">
          <p className="soft small">{t("q.selfText")}</p>
          {!selfReveal ? (
            <button className="btn primary lg block" onClick={showSelfAnswer}>
              {t("q.showRef")}
            </button>
          ) : (
            <>
              <div className="notice info">
                <div className="stack tight">
                  <b>{t("q.ref")}</b>
                  <span>{selfReveal.answerText}</span>
                  {selfReveal.explanation && <span className="small soft">{selfReveal.explanation}</span>}
                </div>
              </div>
              <div className="btn-row">
                <button className="btn lg" disabled={busy} onClick={() => onSubmit({ selfCorrect: false })}>
                  {t("q.selfWrong")}
                </button>
                <button className="btn primary lg" disabled={busy} onClick={() => onSubmit({ selfCorrect: true })}>
                  {t("q.selfRight")}
                </button>
              </div>
            </>
          )}
          {revealErr && <div className="error">{revealErr}</div>}
        </div>
      )}

      {allowSkip && !done && (
        <div className="center">
          <button className="btn ghost small" disabled={busy} onClick={() => onSubmit({ skip: true })}>
            {t("q.skip")}
          </button>
        </div>
      )}
    </section>
  );
}
