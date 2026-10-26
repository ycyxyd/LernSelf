import { useCallback, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { QuestionView, type SubmitPayload } from "../components/QuestionView";
import { TutorPanel } from "../components/TutorPanel";
import { Confetti, ErrorBox, Loading, Mascot, Stars, TopBar, useLoad } from "../components/ui";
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
  const [tutor, setTutor] = useState<null | "hint" | "chat">(null);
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

  const finished = showSummary;
  const correctCount = log.filter(Boolean).length;
  const name = topic.data?.name ?? "";

  if (timeUp)
    return (
      <>
        <TopBar title={name} back={`/learn/${cid}`} />
        <main className="page narrow center">
          <div className="celebrate">🌙</div>
          <h1>{timeUp}</h1>
          <Link className="btn primary lg" to={`/learn/${cid}`}>
            回到首页
          </Link>
        </main>
      </>
    );

  return (
    <>
      <TopBar
        title={name}
        back={`/learn/${cid}/topic/${tid}`}
        right={<Stars n={stars} />}
      />
      <main className="page narrow">
        <div className="row between" style={{ marginBottom: 12 }}>
          <div className="dots" aria-label={`第 ${Math.min(log.length + 1, ROUND)} 题，共 ${ROUND} 题`}>
            {Array.from({ length: ROUND }, (_, i) => (
              <i key={i} className={i < log.length ? (log[i] ? "ok" : "no") : i === log.length ? "cur" : ""} />
            ))}
          </div>
          {context === "review" && <span className="chip good">复习</span>}
        </div>

        {!!err && <ErrorBox error={err} onRetry={loadNext} />}
        {!q && busy && <Loading text="小灯在挑题…" />}

        {q && !finished && (
          <>
            <QuestionView
              key={seq}
              cid={cid}
              question={q}
              busy={busy}
              checked={res ? { correct: res.correct, reveal: res.reveal } : null}
              onSubmit={submit}
            />
            {!res && (
              <div className="center" style={{ marginTop: 12 }}>
                <button className="btn" onClick={() => setTutor("hint")}>
                  <Mascot size={28} mood="think" /> 给我一点提示
                </button>
              </div>
            )}
            {res && (
              <div className={`feedback ${res.correct ? "right" : "wrong"}`} role="status">
                <div className="row" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}>
                  <Mascot size={48} mood={res.correct ? "cheer" : "think"} />
                  <div style={{ flex: 1 }}>
                    <h3>{res.message}</h3>
                    {res.reason && <div className="tiny">{res.reason}</div>}
                    {!res.correct && (
                      <div style={{ marginTop: 6 }}>
                        正确答案：<b>{res.reveal.answerText}</b>
                      </div>
                    )}
                    {res.reveal.explanation && (
                      <div className="muted" style={{ marginTop: 6 }}>
                        {res.reveal.explanation}
                      </div>
                    )}
                    {res.starsAfter > res.starsBefore && (
                      <div style={{ marginTop: 6 }}>
                        <b>星星升级！</b> <Stars n={res.starsAfter} />
                      </div>
                    )}
                  </div>
                </div>
                {res.suggest && (
                  <div className="notice" style={{ marginTop: 12 }}>
                    {res.suggest.text}{" "}
                    <Link to={`/learn/${cid}/topic/${res.suggest.id}`}>去看看「{res.suggest.name}」</Link>
                  </div>
                )}
                <div className="row" style={{ marginTop: 14 }}>
                  <button className="btn primary lg" style={{ flex: 1 }} disabled={busy} onClick={() => (log.length >= ROUND ? setShowSummary(true) : loadNext())}>
                    {log.length >= ROUND ? "看看成绩" : "下一题 →"}
                  </button>
                  {!res.correct && (
                    <button className="btn lg" onClick={() => setTutor("hint")}>
                      <Mascot size={28} /> 小灯讲讲
                    </button>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {finished && (
          <RoundSummary
            cid={cid}
            tid={tid}
            correct={correctCount}
            total={log.length}
            stars0={stars0 ?? 0}
            stars={stars}
            onAgain={() => {
              setStars0(stars);
              setRound((r) => r + 1);
            }}
          />
        )}
      </main>

      {tutor && q && (
        <TutorPanel
          cid={cid}
          topicId={tid}
          topicName={name}
          questionId={q.id}
          start={
            tutor === "hint"
              ? { mode: "hint", questionId: q.id, answer: res ? lastAnswer : "", tries: res ? wrongTries : 0 }
              : null
          }
          onClose={() => setTutor(null)}
        />
      )}
    </>
  );
}

function RoundSummary(props: {
  cid: string;
  tid: string;
  correct: number;
  total: number;
  stars0: number;
  stars: number;
  onAgain: () => void;
}) {
  const { cid, correct, total, stars0, stars, onAgain } = props;
  const great = correct >= total - 1;
  return (
    <div className="card center" style={{ padding: 26 }}>
      <Confetti show={great || stars > stars0} />
      <div className="celebrate">{great ? "🏆" : correct >= total / 2 ? "👍" : "💪"}</div>
      <h1 style={{ marginTop: 12 }}>
        答对 {correct} / {total} 道
      </h1>
      <div style={{ fontSize: "2rem" }}>
        <Stars n={stars} />
      </div>
      <p className="muted">
        {stars >= 3
          ? "这个知识点你已经掌握了！过几天小灯会提醒你复习。"
          : stars > stars0
            ? "进步了！再练一轮就更稳啦。"
            : great
              ? "做得很好，再练一轮把星星点亮吧。"
              : "错题是最好的老师。看看解析，或者请小灯讲讲，再来一轮。"}
      </p>
      <div className="stack" style={{ marginTop: 10 }}>
        <button className="btn primary lg block" onClick={onAgain}>
          再练 {total} 道
        </button>
        <Link className="btn lg block" to={`/learn/${cid}`}>
          回到首页
        </Link>
      </div>
    </div>
  );
}
