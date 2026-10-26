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

const LEVEL_LABEL: Record<number, string> = { 1: "基础", 2: "标准", 3: "挑战" };

function coarsePointer(): boolean {
  try {
    return window.matchMedia("(pointer: coarse)").matches;
  } catch {
    return false;
  }
}

const NUM_PART = /^[+-]?\d+(\.\d+)?(\/\d+(\.\d+)?)?%?$/;

export function QuestionView({ cid, question, checked, busy, onSubmit, allowSkip = true }: Props) {
  const [choice, setChoice] = useState<string>("");
  const [text, setText] = useState("");
  const [hint, setHint] = useState("");
  const [selfReveal, setSelfReveal] = useState<Reveal | null>(null);
  const [revealErr, setRevealErr] = useState("");
  const touch = useMemo(coarsePointer, []);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setChoice("");
    setText("");
    setHint("");
    setSelfReveal(null);
    setRevealErr("");
    if (!touch && (question.type === "numeric" || question.type === "short")) {
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [question.id, question.type, touch]);

  const done = !!checked;

  function submitText() {
    const v = text.trim();
    if (!v) {
      setHint("先写下你的答案哦");
      return;
    }
    if (question.type === "numeric") {
      const parts = v.split(/[,，、;；]+/).filter((p) => p.trim());
      const looksNumeric = parts.every((p) => NUM_PART.test(p.replace(/\s/g, "")));
      if (!looksNumeric && !/\d/.test(v)) {
        setHint("这道题要填数字，分数写成 3/8 的样子");
        return;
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

  return (
    <div className="qcard" data-qid={question.id} data-qtype={question.type}>
      <div className="row between">
        <span className="chip">{LEVEL_LABEL[question.level] ?? "练习"}</span>
        {question.type === "self" && <span className="chip warn">自己判断</span>}
      </div>
      <div className="qprompt">{question.prompt}</div>
      {question.figure && <Figure svg={question.figure} />}

      {question.type === "choice" && (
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
                aria-pressed={choice === c.key}
                className={`choice ${isAnswer ? "right" : ""} ${isWrongPick ? "wrong" : ""}`}
                disabled={done || busy}
                onClick={() => setChoice(c.key)}
              >
                <span className="key">{c.key}</span>
                <span>{c.text}</span>
              </button>
            );
          })}
          {!done && (
            <button
              className="btn primary lg block"
              disabled={!choice || busy}
              onClick={() => onSubmit({ answer: choice })}
            >
              就选它！
            </button>
          )}
        </div>
      )}

      {(question.type === "numeric" || question.type === "short") && (
        <div>
          <label className="sr-only" htmlFor={`ans-${question.id}`}>
            你的答案
          </label>
          <div className="row" style={{ flexWrap: "nowrap" }}>
            <input
              id={`ans-${question.id}`}
              ref={inputRef}
              className="answer-box"
              value={text}
              placeholder={question.type === "numeric" ? "填数字" : "写下答案"}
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
            {question.percent && <b style={{ fontSize: "1.6rem" }}>%</b>}
          </div>
          {question.type === "numeric" && !done && (
            <div className="keypad" aria-label="数字键盘">
              {["7", "8", "9", "⌫", "4", "5", "6", "/", "1", "2", "3", ".", "-", "0", ","].map((k) => (
                <button key={k} type="button" onClick={() => press(k)} aria-label={k === "⌫" ? "删除" : k}>
                  {k}
                </button>
              ))}
              <button type="button" onClick={() => press("C")} aria-label="清空">
                C
              </button>
            </div>
          )}
          {hint && <div className="error">{hint}</div>}
          {!done && (
            <button className="btn primary lg block" style={{ marginTop: 14 }} disabled={busy} onClick={submitText}>
              写好了
            </button>
          )}
          {done && checked?.correct === false && (
            <div className="muted" style={{ marginTop: 10 }}>
              你的答案：<b>{text || "（没写）"}</b>
            </div>
          )}
        </div>
      )}

      {question.type === "self" && !done && (
        <div className="stack">
          <p className="muted">这道题请写在纸上，写好以后看参考答案，自己判断对不对。</p>
          {!selfReveal ? (
            <button className="btn primary lg block" onClick={showSelfAnswer}>
              我写好了，看参考答案
            </button>
          ) : (
            <>
              <div className="notice">
                <div className="label">参考答案</div>
                <div>{selfReveal.answerText}</div>
                {selfReveal.explanation && <div className="muted tiny">{selfReveal.explanation}</div>}
              </div>
              <div className="row">
                <button className="btn teal lg" disabled={busy} onClick={() => onSubmit({ selfCorrect: true })}>
                  ✓ 我做对了
                </button>
                <button className="btn lg" disabled={busy} onClick={() => onSubmit({ selfCorrect: false })}>
                  还没做对
                </button>
              </div>
            </>
          )}
          {revealErr && <div className="error">{revealErr}</div>}
        </div>
      )}

      {allowSkip && !done && (
        <div className="center" style={{ marginTop: 12 }}>
          <button className="btn ghost tiny" disabled={busy} onClick={() => onSubmit({ skip: true })}>
            这题我还不会
          </button>
        </div>
      )}
    </div>
  );
}
