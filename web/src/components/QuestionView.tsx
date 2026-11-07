import { Delete } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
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
  /** 已经判过：显示对错，不能再改 */
  checked?: { correct: boolean | null; reveal: Reveal } | null;
  busy?: boolean;
  onSubmit: (p: SubmitPayload) => void;
  allowSkip?: boolean;
}

const LEVEL_LABEL: Record<number, string> = { 1: "基础", 2: "标准", 3: "提高" };
const NUM_PART = /^[+-]?\d+(\.\d+)?(\/\d+(\.\d+)?)?%?$/;
const KEYS = ["7", "8", "9", "⌫", "4", "5", "6", "/", "1", "2", "3", ".", "-", "0", ",", "C"];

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

  useEffect(() => {
    if (!touch && (question.type === "numeric" || question.type === "short")) {
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [question.id, question.type, touch]);

  function submitText() {
    const v = text.trim();
    if (!v) return setHint("请先填写答案");
    if (question.type === "numeric") {
      const parts = v.split(/[,，、;；]+/).filter((p) => p.trim());
      if (!parts.every((p) => NUM_PART.test(p.replace(/\s/g, ""))) && !/\d/.test(v)) {
        return setHint("这道题要填数字，分数写成 3/8");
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
    <section className="qcard" data-qid={question.id} data-qtype={question.type} aria-label="题目">
      <div className="row">
        <span className="chip">{LEVEL_LABEL[question.level] ?? "练习"}</span>
        {question.type === "self" && <span className="chip warn">自己判断</span>}
      </div>
      <p className="qprompt">{question.prompt}</p>
      {question.figure && <Figure svg={question.figure} />}

      {question.type === "choice" && (
        <div className="stack">
          <div className="choices" role="radiogroup" aria-label="选项">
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
                  <span>{c.text}</span>
                </button>
              );
            })}
          </div>
          {!done && (
            <button className="btn primary lg block" disabled={!choice || busy} onClick={() => onSubmit({ answer: choice })}>
              提交
            </button>
          )}
        </div>
      )}

      {(question.type === "numeric" || question.type === "short") && (
        <div className="stack">
          <div className="field">
            <label htmlFor={`ans-${question.id}`}>答案</label>
            <div className="answer-row">
              <input
                id={`ans-${question.id}`}
                ref={inputRef}
                className={`answer-input ${inputState}`}
                value={text}
                placeholder={question.type === "numeric" ? "输入数字" : "输入答案"}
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
            <div className="keypad" aria-label="数字键盘">
              {KEYS.map((k) => (
                <button key={k} type="button" onClick={() => press(k)}
                  aria-label={k === "⌫" ? "删除" : k === "C" ? "清空" : k}>
                  {k === "⌫" ? <Delete size={20} aria-hidden="true" /> : k}
                </button>
              ))}
            </div>
          )}
          {hint && <div className="error">{hint}</div>}
          {!done && (
            <button className="btn primary lg block" disabled={busy} onClick={submitText}>
              提交
            </button>
          )}
        </div>
      )}

      {question.type === "self" && !done && (
        <div className="stack">
          <p className="soft small">这道题写在纸上。写完后查看参考答案，自己判断是否正确。</p>
          {!selfReveal ? (
            <button className="btn primary lg block" onClick={showSelfAnswer}>
              查看参考答案
            </button>
          ) : (
            <>
              <div className="notice info">
                <div className="stack tight">
                  <b>参考答案</b>
                  <span>{selfReveal.answerText}</span>
                  {selfReveal.explanation && <span className="small soft">{selfReveal.explanation}</span>}
                </div>
              </div>
              <div className="btn-row">
                <button className="btn lg" disabled={busy} onClick={() => onSubmit({ selfCorrect: false })}>
                  没做对
                </button>
                <button className="btn primary lg" disabled={busy} onClick={() => onSubmit({ selfCorrect: true })}>
                  做对了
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
            这题不会，跳过
          </button>
        </div>
      )}
    </section>
  );
}
