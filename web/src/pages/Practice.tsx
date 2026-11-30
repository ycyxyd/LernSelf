import { Check, Clock, Lightbulb, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { QuestionView, type SubmitPayload } from "../components/QuestionView";
import { RewardBanner } from "../components/RewardBanner";
import { ReportButton } from "../components/ReportButton";
import { TutorPanel } from "../components/TutorPanel";
import { ErrorBox, Loading, Mastery, TopBar, useLoad } from "../components/ui";
import { t } from "../i18n";
import { ApiError, api } from "../lib/api";
import { rewardView } from "../lib/rewardText";
import { BUDDIES, childThemes } from "../lib/theme";
import { unitLabel } from "./Topic";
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
      // neue Aufgabe erst tauschen, wenn sie da ist, damit die alte beim Laden nicht klickbar bleibt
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
  const sub = topic.data ? `${topic.data.gradeLabel} · ${topic.data.pathTitle || unitLabel(topic.data.unit)}` : undefined;
  const correctCount = log.filter(Boolean).length;
  const rv = res ? rewardView(res.correct, res.reward) : null;
  const ct = childThemes()[cid];
  const buddy = ct ? BUDDIES[ct.stage] : undefined;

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
            {t("practice.backToday")}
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
          aria-label={t("practice.roundAria", { n: log.length, c: correctCount })}>
          {Array.from({ length: ROUND }, (_, i) => (
            <i key={i} className={i < log.length ? (log[i] ? "ok" : "no") : i === log.length && !showSummary ? "cur" : ""} />
          ))}
        </div>
        {context === "review" && <span className="chip good" style={{ alignSelf: "flex-start" }}>{t("practice.review")}</span>}

        {!!err && <ErrorBox error={err} onRetry={loadNext} />}
        {!q && busy && <Loading text={t("practice.loading")} />}

        {q && !showSummary && (
          <>
            <QuestionView key={seq} cid={cid} question={q} busy={busy}
              checked={res ? { correct: res.correct, reveal: res.reveal } : null} onSubmit={submit} />
            {!res && (
              <button className="btn block" onClick={() => setTutor("hint")}>
                <Lightbulb size={18} aria-hidden="true" /> {t("practice.hint")}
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
                        {t("practice.rightAnswer")} <b>{res.reveal.answerText}</b>
                      </span>
                    )}
                    {res.reveal.explanation && <span className="body">{res.reveal.explanation}</span>}
                    <span className="body row" style={{ gap: 8 }}>
                      {t("practice.level")} <Mastery n={res.starsAfter} />
                      {res.starsAfter > res.starsBefore && <span className="chip good">{t("practice.up")}</span>}
                    </span>
                  </div>
                </section>
                {rv && <RewardBanner view={rv} buddy={buddy} />}
                <ReportButton key={`r${seq}`} cid={cid} kind="question" refId={q.id} excerpt={q.prompt}
                  label={t("report.question")} />
                {res.suggest && (
                  <div className="notice">
                    <div>
                      {res.suggest.text} <Link to={`/learn/${cid}/topic/${res.suggest.id}`}>{t("practice.see", { name: res.suggest.name })}</Link>
                    </div>
                  </div>
                )}
                <div className="bottom-actions">
                  <div className="btn-row">
                    <button className="btn lg" onClick={() => setTutor("hint")}>
                      <Lightbulb size={18} aria-hidden="true" /> {t("practice.explain")}
                    </button>
                    <button className="btn primary lg" disabled={busy}
                      onClick={() => (log.length >= ROUND ? setShowSummary(true) : loadNext())}>
                      {log.length >= ROUND ? t("practice.result") : t("practice.next")}
                    </button>
                  </div>
                </div>
              </>
            )}
          </>
        )}

        {showSummary && (
          <section className="card pad-lg stack loose" aria-label={t("practice.roundResult")}>
            <div className="page-head">
              <span className="eyebrow">{t("practice.roundDone")}</span>
              <h1>{t("practice.score", { c: correctCount, n: log.length })}</h1>
            </div>
            <div className="row between">
              <span className="soft">{t("practice.level")}</span>
              <Mastery n={stars} />
            </div>
            <p className="small soft">
              {stars >= 3 ? t("practice.msgMastered") : stars > (stars0 ?? 0) ? t("practice.msgUp") : t("practice.msgTry")}
            </p>
            <div className="stack">
              <button className="btn primary lg block" onClick={() => {
                setStars0(stars);
                setRound((r) => r + 1);
              }}>
                {t("practice.again", { n: ROUND })}
              </button>
              <Link className="btn lg block" to={`/learn/${cid}`}>
                {t("practice.backToday")}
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
