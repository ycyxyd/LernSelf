import { useCallback, useEffect, useRef, useState } from "react";
import { streamTutor, type TutorAsk } from "../lib/api";
import { Mascot } from "./ui";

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

const QUICK = ["能举个生活中的例子吗？", "我还是不太明白", "再出一道小题考考我"];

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
      <div className="backdrop tutor" onClick={onClose} />
      <section className="tutor-sheet" role="dialog" aria-label="和小灯聊聊">
        <div className="tutor-head">
          <Mascot size={44} mood={busy ? "think" : "happy"} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>小灯</b>
            <div className="muted tiny" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              AI 学习小助手 · {topicName}
            </div>
          </div>
          <button className="btn icon ghost" onClick={onClose} aria-label="关闭">
            ✕
          </button>
        </div>
        <div className="tutor-body" ref={bodyRef} aria-live="polite">
          {msgs.length === 0 && (
            <div className="bubble tutor">你好！我是小灯，一个 AI 学习小助手。关于「{topicName}」有什么不懂的，都可以问我。</div>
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
          {err && <div className="notice bad tiny">{err}</div>}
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
            问小灯
          </label>
          <input
            id="tutor-in"
            className="input"
            value={input}
            maxLength={400}
            placeholder="问小灯一个问题…"
            onChange={(e) => setInput(e.target.value)}
            autoComplete="off"
          />
          <button className="btn primary" disabled={busy || !input.trim()}>
            发送
          </button>
        </form>
        <div className="muted tiny center" style={{ padding: "0 12px 8px" }}>
          小灯是 AI，也会出错。不要告诉它你的真实姓名、住址和电话。
        </div>
      </section>
    </>
  );
}
