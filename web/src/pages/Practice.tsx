import { Check, Clock, Lightbulb, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { QuestionView, type SubmitPayload } from "../components/QuestionView";
import { TutorPanel } from "../components/TutorPanel";
import { ErrorBox, Loading, Mastery, TopBar, useLoad } from "../components/ui";
import { ApiError, api } from "../lib/api";
import type { AttemptResult, Question } from "../lib/types";

const ROUND = 5;

export function Practice() {
  const { cid = "", tid = "" } = useParams();
  const [sp] = useSearchParams();
  const context = sp.get("ctx") === "review" ? "review" : "practice";
  const topic = useLoad(() => api.topic(cid, tid), [cid, tid]);

  const [q, setQ] = useState<Question | null>(null);
  const [res, setRes] = useState<AttemptResult | null>(null);
  const [lastAnswer, setLastAnswer] = useState("");
  const [log, setLog] = useState<(boolean | null)[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const [timeUp, setTimeUp] = useState("");
  const [stars0, setStars0] = useState<number | null>(null);
  const [stars, setStars] = useState(0);
  const [wrongTries, setWrongTries] = useState(0);
  const [tutor, setTutor] = useState<null | "hint">(null);
  const [round, setRound] = useState(0);
  const [showSummary, setShowSummary] = useState(false);
  const [seq, setSeq] = useState(0);

  const loadNext = useCallback(async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api.nextQuestion(cid, tid);
      // 新题到了再一起换掉，避免旧题在加载期间又能点
      setQ(r.question);
      setRes(null);
      setSeq((s) => s + 1);
    } catch (e) {
      if (e instanceof ApiError && e.status === 423) setTimeUp(e.message);
      else setErr(e);
    } finally {
      setBusy(false);
    }
  }, [cid, tid]);

  useEffect(() => {
    setLog([]);
    setShowSummary(false);
    void loadNext();
  }, [loadNext, round]);

  useEffect(() => {
    if (topic.data && stars0 === null) {
      setStars0(topic.data.state?.stars ?? 0);
      setStars(topic.data.state?.stars ?? 0);
    }
  }, [topic.data, stars0]);

  async function submit(p: SubmitPayload) {
    if (!q) return;
    setBusy(true);
    setErr(null);
    setLastAnswer(p.answer ?? "");
    try {
      const r = await api.attempt(cid, { questionId: q.id, ...p, context });
      setRes(r);
      setStars(r.starsAfter);
      setLog((l) => [...l, r.correct]);
      setWrongTries((n) => (r.correct ? 0 : n + 1));
    } catch (e) {
      setErr(e);
    } finally {
      setBusy(false);
    }
  }

  const name = topic.data?.name ?? "";
  const sub = topic.data ? `${topic.data.gradeLabel} · ${topic.data.unit.replace(/^.*?册\s*/, "")}` : undefined;
  const correctCount = log.filter(Boolean).length;

  if (timeUp)
    return (
      <>
        <TopBar title={name} back={`/learn/${cid}`} />
        <main className="page narrow with-bar">
          <div className="notice info">
            <Clock size={18} aria-hidden="true" />
            <div>{timeUp}</div>
          </div>
          <Link className="btn primary lg block" to={`/learn/${cid}`}>
            返回今日
          </Link>
        </main>
      </>
    );

  return (
    <div className="no-tabs">
      <TopBar title={name} sub={sub} back={`/learn/${cid}/topic/${tid}`}
        right={showSummary ? undefined : `${Math.min(log.length + (res ? 0 : 1), ROUND)} / ${ROUND}`} />
      <main className="page narrow with-bar">
        <div className="segments" style={{ gridTemplateColumns: `repeat(${ROUND}, minmax(0, 1fr))` }}
          aria-label={`本轮已答 ${log.length} 题，答对 ${correctCount} 题`}>
          {Array.from({ length: ROUND }, (_, i) => (
            <i key={i} className={i < log.length ? (log[i] ? "ok" : "no") : i === log.length && !showSummary ? "cur" : ""} />
          ))}
        </div>
        {context === "review" && <span className="chip good" style={{ alignSelf: "flex-start" }}>复习</span>}

        {!!err && <ErrorBox error={err} onRetry={loadNext} />}
        {!q && busy && <Loading text="正在选题" />}

        {q && !showSummary && (
          <>
            <QuestionView key={seq} cid={cid} question={q} busy={busy}
              checked={res ? { correct: res.correct, reveal: res.reveal } : null} onSubmit={submit} />
            {!res && (
              <button className="btn block" onClick={() => setTutor("hint")}>
                <Lightbulb size={18} aria-hidden="true" /> 请 AI 助教提示
              </button>
            )}
            {res && (
              <>
                <section className={`feedback ${res.correct ? "right" : "wrong"}`} role="status">
                  <span className="badge">{res.correct ? <Check size={16} strokeWidth={2.4} /> : <X size={16} strokeWidth={2.4} />}</span>
                  <div className="stack tight">
                    <span className="head">{res.message}</span>
                    {res.reason && <span className="body">{res.reason}</span>}
                    {!res.correct && (
                      <span className="body">
                        正确答案：<b>{res.reveal.answerText}</b>
                      </span>
                    )}
                    {res.reveal.explanation && <span className="body">{res.reveal.explanation}</span>}
                    <span className="body row" style={{ gap: 8 }}>
                      掌握度 <Mastery n={res.starsAfter} />
                      {res.starsAfter > res.starsBefore && <span className="chip good">提升</span>}
                    </span>
                  </div>
                </section>
                {res.suggest && (
                  <div className="notice">
                    <div>
                      {res.suggest.text} <Link to={`/learn/${cid}/topic/${res.suggest.id}`}>查看「{res.suggest.name}」</Link>
                    </div>
                  </div>
                )}
                <div className="bottom-actions">
                  <div className="btn-row">
                    <button className="btn lg" onClick={() => setTutor("hint")}>
                      <Lightbulb size={18} aria-hidden="true" /> AI 助教讲解
                    </button>
                    <button className="btn primary lg" disabled={busy}
                      onClick={() => (log.length >= ROUND ? setShowSummary(true) : loadNext())}>
                      {log.length >= ROUND ? "查看结果" : "下一题"}
                    </button>
                  </div>
                </div>
              </>
            )}
          </>
        )}

        {showSummary && (
          <section className="card pad-lg stack loose" aria-label="本轮结果">
            <div className="page-head">
              <span className="eyebrow">本轮完成</span>
              <h1>
                答对 {correctCount} / {log.length} 题
              </h1>
            </div>
            <div className="row between">
              <span className="soft">掌握度</span>
              <Mastery n={stars} />
            </div>
            <p className="small soft">
              {stars >= 3
                ? "这个知识点已经掌握，过几天会安排复习。"
                : stars > (stars0 ?? 0)
                  ? "掌握度提升了，再练一轮会更稳。"
                  : "看一看错题的解析，或者请 AI 助教讲解后再练一轮。"}
            </p>
            <div className="stack">
              <button className="btn primary lg block" onClick={() => {
                setStars0(stars);
                setRound((r) => r + 1);
              }}>
                再练 {ROUND} 题
              </button>
              <Link className="btn lg block" to={`/learn/${cid}`}>
                返回今日
              </Link>
            </div>
          </section>
        )}
      </main>

      {tutor && q && (
        <TutorPanel cid={cid} topicId={tid} topicName={name} questionId={q.id}
          start={{ mode: "hint", questionId: q.id, answer: res ? lastAnswer : "", tries: res ? wrongTries : 0 }}
          onClose={() => setTutor(null)} />
      )}
    </div>
  );
}
