import { Lightbulb, Send, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { streamTutor, type TutorAsk } from "../lib/api";

interface Msg {
  role: "tutor" | "child";
  text: string;
  kind?: "blocked" | "notice";
}

interface Props {
  cid: string;
  topicId: string;
  topicName: string;
  /** 打开时自动发的第一条请求（讲解或提示） */
  start?: Omit<TutorAsk, "topicId"> | null;
  questionId?: string;
  onClose: () => void;
}

const QUICK = ["举一个生活中的例子", "我还是不太明白", "出一道小题考考我"];

export function TutorPanel({ cid, topicId, topicName, start, questionId, onClose }: Props) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const bodyRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const startedRef = useRef(false);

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
      <section className="tutor-sheet" role="dialog" aria-label="AI 助教">
        <div className="tutor-head">
          <span className="icon-box accent">
            <Lightbulb size={20} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div className="grow">
            <b>AI 助教</b>
            <div className="xsmall muted ellipsis">{topicName}</div>
          </div>
          <button className="btn icon ghost" onClick={onClose} aria-label="关闭">
            <X size={20} />
          </button>
        </div>
        <div className="tutor-body" ref={bodyRef} aria-live="polite">
          {msgs.length === 0 && (
            <div className="bubble tutor">关于「{topicName}」有什么不懂的，可以直接问我。</div>
          )}
          {msgs.map((m, i) => (
            <div
              key={i}
              className={`bubble ${m.role} ${m.kind === "blocked" ? "blocked" : ""} ${
                busy && i === msgs.length - 1 && m.role === "tutor" ? "typing" : ""
              }`}
            >
              {m.text}
            </div>
          ))}
          {err && <div className="notice bad">{err}</div>}
        </div>
        <div className="quick">
          {QUICK.map((q) => (
            <button key={q} disabled={busy} onClick={() => send(q)}>
              {q}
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
            向 AI 助教提问
          </label>
          <input id="tutor-in" className="input" value={input} maxLength={400} placeholder="输入问题"
            onChange={(e) => setInput(e.target.value)} autoComplete="off" />
          <button className="btn primary icon" disabled={busy || !input.trim()} aria-label="发送">
            <Send size={18} />
          </button>
        </form>
        <p className="xsmall muted center" style={{ padding: "0 16px 10px" }}>
          AI 助教的回答可能有错。不要告诉它真实姓名、住址和电话。
        </p>
      </section>
    </>
  );
}
