import { Check, ChevronRight, Clock, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { QuestionView, type SubmitPayload } from "../components/QuestionView";
import { ErrorBox, Loading, TopBar, useLoad } from "../components/ui";
import { fmtDate, t, type Key } from "../i18n";
import { ApiError, api } from "../lib/api";
import { useMeta } from "../lib/meta";
import type { DiagPayload, DiagStatus, DiagSummary } from "../lib/types";

const STATUS: Record<DiagStatus, { label: Key; cls: string }> = {
  mastered: { label: "diagStatus.mastered", cls: "good" },
  shaky: { label: "diagStatus.shaky", cls: "warn" },
  weak: { label: "diagStatus.weak", cls: "bad" },
  unknown: { label: "diagStatus.unknown", cls: "" },
};

export function DiagnoseStart() {
  const { cid = "" } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const home = useLoad(() => api.home(cid), [cid]);
  const past = useLoad(() => api.diagnoses(cid), [cid]);
  const [subject, setSubject] = useState(sp.get("subject") || "");
  const [grade, setGrade] = useState<number | null>(null);
  const [unit, setUnit] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);

  useEffect(() => {
    if (home.data && !subject && home.data.subjects[0]) setSubject(home.data.subjects[0].id);
  }, [home.data, subject]);

  const subj = home.data?.subjects.find((s) => s.id === subject);
  useEffect(() => {
    if (!subj || !home.data) return;
    const g = home.data.child.grade;
    setGrade(subj.grades.some((x) => x.grade === g) ? g : subj.grades[subj.grades.length - 1]?.grade ?? null);
    setUnit("");
  }, [subj, home.data]);

  const units = useLoad(() => (subject && grade ? api.units(subject, grade) : Promise.resolve(null)), [subject, grade]);

  async function start() {
    if (!subject || !grade) return;
    setBusy(true);
    setErr(null);
    try {
      const d = await api.startDiagnosis(cid, { subject, grade, unit: unit || undefined });
      nav(`/learn/${cid}/diagnose/${d.id}`, { replace: true });
    } catch (e) {
      setErr(e);
      setBusy(false);
    }
  }

  if (home.loading && !home.data) return <Loading />;
  const readyPaths = home.data?.paths.filter((p) => p.status === "ready") ?? [];

  return (
    <div className="no-tabs">
      <TopBar title={t("diag.title")} back={`/learn/${cid}`} />
      <main className="page narrow with-bar">
        <div className="page-head">
          <h1>{t("diag.head")}</h1>
          <p className="soft small">{t("diag.lead")}</p>
        </div>

        {home.data && home.data.subjects.length > 0 && (
          <section className="card stack loose">
            <div className="field">
              <span className="label">{t("diag.subject")}</span>
              <div className="pills">
                {home.data.subjects.map((s) => (
                  <button key={s.id} aria-pressed={s.id === subject} onClick={() => setSubject(s.id)}>
                    {s.name}
                  </button>
                ))}
              </div>
            </div>
            {subj && (
              <div className="field">
                <label htmlFor="dgrade">{t("diag.grade")}</label>
                <select id="dgrade" className="input" value={grade ?? ""} onChange={(e) => setGrade(Number(e.target.value))}>
                  {subj.grades.map((g) => (
                    <option key={g.grade} value={g.grade}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {units.data && (
              <div className="field">
                <label htmlFor="unit">{t("diag.range")}</label>
                <select id="unit" className="input" value={unit} onChange={(e) => setUnit(e.target.value)}>
                  <option value="">{t("diag.whole")}</option>
                  {units.data.units.map((u) => (
                    <option key={u.unit} value={u.unit}>
                      {t("diag.unitTopics", { unit: u.unit, n: u.topics.length })}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {!!err && <ErrorBox error={err} />}
            <button className="btn primary lg block" disabled={busy || !subject || !grade} onClick={start}>
              {busy ? t("diag.preparing") : t("diag.start")}
            </button>
          </section>
        )}

        {readyPaths.length > 0 && (
          <section className="stack">
            <h2>{t("courses.paths")}</h2>
            <div className="card flush">
              <div className="rows">
                {readyPaths.map((p) => (
                  <Link key={p.id} to={`/learn/${cid}/paths/${p.id}`} className="r">
                    <div className="grow">
                      <div>{p.title}</div>
                      <div className="xsmall muted">{p.subjectName} · {p.gradeLabel}</div>
                    </div>
                    <ChevronRight size={18} aria-hidden="true" style={{ color: "var(--muted-icon)" }} />
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}

        {past.data && past.data.length > 0 && (
          <section className="stack">
            <h2>{t("diag.past")}</h2>
            <div className="card flush">
              <div className="rows">
                {past.data.slice(0, 8).map((d) => (
                  <Link key={d.id} to={`/learn/${cid}/diagnose/${d.id}`} className="r">
                    <div className="grow">
                      <div>{d.title}</div>
                      <div className="xsmall muted">
                        {t("diag.pastMeta", { date: fmtDate(d.createdAt), n: d.asked })}
                        {d.done && t("diag.pastCounts", { m: d.counts.mastered, w: d.counts.weak })}
                      </div>
                    </div>
                    <span className={`chip ${d.done ? "" : "accent"}`}>{d.done ? t("diag.finished") : t("diag.resume")}</span>
                    <ChevronRight size={18} aria-hidden="true" style={{ color: "var(--muted-icon)" }} />
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

export function DiagnoseRun() {
  const { cid = "", did = "" } = useParams();
  const [state, setState] = useState<DiagPayload | null>(null);
  const [fb, setFb] = useState<DiagPayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const [timeUp, setTimeUp] = useState("");

  useEffect(() => {
    let alive = true;
    api
      .diagnosis(cid, did)
      .then((d) => alive && setState(d))
      .catch((e) => alive && setErr(e));
    return () => {
      alive = false;
    };
  }, [cid, did]);

  async function submit(p: SubmitPayload) {
    const q = state?.item?.question;
    if (!q) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await api.answerDiagnosis(cid, did, { questionId: q.id, ...p });
      if (r.stale) setState(r);
      else setFb(r);
    } catch (e) {
      if (e instanceof ApiError && e.status === 423) setTimeUp(e.message);
      else setErr(e);
    } finally {
      setBusy(false);
    }
  }

  function next() {
    if (fb) setState(fb);
    setFb(null);
  }

  if (timeUp)
    return (
      <main className="page narrow">
        <div className="notice info">
          <Clock size={18} aria-hidden="true" />
          <div>{timeUp}</div>
        </div>
        <Link className="btn primary lg block" to={`/learn/${cid}`}>
          {t("diag.backToday")}
        </Link>
      </main>
    );
  if (!state && !err) return <Loading text={t("diag.preparing")} />;

  const summary = state?.done ? state.summary : null;
  const prog = state?.progress;
  const q = state?.item?.question;
  const back = state?.path ? `/learn/${cid}/paths/${state.path}` : `/learn/${cid}`;

  return (
    <div className="no-tabs">
      <TopBar title={summary ? t("diag.result") : t("diag.title")} back={back}
        right={!summary && prog ? t("diag.question", { n: prog.asked + 1 }) : undefined} />
      <main className="page narrow with-bar">
        {!!err && <ErrorBox error={err} />}
        {!summary && state?.item && q && (
          <>
            <div className="stack tight">
              {prog && (
                <div className="bar thin">
                  <i style={{ width: `${Math.min(100, (prog.asked / prog.budget) * 100)}%` }} />
                </div>
              )}
              <div className="row between xsmall muted">
                <span>
                  {state.item.topic.name} · {state.item.topic.gradeLabel}
                </span>
                {prog && <span>{t("diag.max", { n: prog.budget })}</span>}
              </div>
            </div>
            <QuestionView key={`${q.id}-${prog?.asked ?? 0}`} cid={cid} question={q} busy={busy}
              checked={fb ? { correct: fb.correct ?? null, reveal: fb.reveal! } : null} onSubmit={submit} />
            {fb && (
              <>
                <section className={`feedback ${fb.correct ? "right" : "wrong"}`} role="status">
                  <span className="badge">{fb.correct ? <Check size={16} strokeWidth={2.4} /> : <X size={16} strokeWidth={2.4} />}</span>
                  <div className="stack tight">
                    <span className="head">{fb.correct ? t("diag.correct") : t("diag.recorded")}</span>
                    {!fb.correct && fb.reveal && (
                      <span className="body">
                        {t("practice.rightAnswer")} <b>{fb.reveal.answerText}</b>
                      </span>
                    )}
                  </div>
                </section>
                <div className="bottom-actions">
                  <button className="btn primary lg block" onClick={next}>
                    {fb.done ? t("diag.showResult") : t("diag.next")}
                  </button>
                </div>
              </>
            )}
          </>
        )}
        {summary && <DiagResult cid={cid} s={summary} pathId={state?.path} />}
      </main>
    </div>
  );
}

function DiagResult({ cid, s, pathId }: { cid: string; s: DiagSummary; pathId?: string }) {
  const { meta } = useMeta();
  const aiDraft = !!pathId || !!meta?.packs.some((p) => p.review_status === "ai-draft");
  const allGood = s.roots.length === 0 && s.path.length === 0;
  const first = s.path.find((p) => p.status !== "mastered");
  const testedCount = Object.keys(s.tested ?? {}).length;
  const testedMastered = Object.values(s.tested ?? {}).filter((v) => v === "mastered").length;
  const inferred = Math.max(0, s.counts.mastered - testedMastered);
  const shaky = s.path.filter((p) => p.status !== "mastered").length;

  return (
    <div className="stack loose">
      <section className="card pad-lg stack loose">
        <div className="page-head">
          <span className="eyebrow">{t("diag.complete")}</span>
          <h1>
            {allGood ? t("diag.allGood") : s.roots.length ? t("diag.needN", { n: s.roots.length }) : t("diag.shakyN", { n: shaky })}
          </h1>
          <p className="small soft">
            {t("diag.summary", { n: s.asked, c: s.correct })}
            {allGood ? t("diag.summaryGood") : t("diag.summaryPlan")}
          </p>
        </div>
        <div className="grid stats3">
          {(["mastered", "shaky", "weak"] as DiagStatus[]).map((k) => (
            <div key={k} className="stat">
              <b>{s.counts[k]}</b>
              <span>{t(STATUS[k].label)}</span>
            </div>
          ))}
        </div>
        {inferred > 0 && <p className="xsmall muted">{t("diag.inferred", { tested: testedCount, n: inferred })}</p>}
      </section>

      {s.roots.length > 0 && (
        <section className="stack">
          <h2>{t("diag.roots")}</h2>
          <p className="small muted">{t("diag.rootsText")}</p>
          <div className="card flush">
            <div className="rows">
              {s.roots.map((r) => (
                <Link key={r.id} to={`/learn/${cid}/topic/${r.id}`} className="r">
                  <div className="grow">
                    <div>{r.name}</div>
                    <div className="xsmall muted">{r.gradeLabel}</div>
                  </div>
                  <span className="chip bad">{t("diagStatus.weak")}</span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {s.path.length > 0 && (
        <section className="stack">
          <h2>{t("diag.path")}</h2>
          <div className="card flush">
            <div className="rows">
              {s.path.map((p, i) => (
                <Link key={p.id} to={`/learn/${cid}/topic/${p.id}`} className="r">
                  <span className="small muted" style={{ width: 20 }}>{i + 1}</span>
                  <div className="grow">
                    <div>{p.name}</div>
                    <div className="xsmall muted">{p.gradeLabel}</div>
                  </div>
                  <span className={`chip ${STATUS[p.status].cls}`}>{t(STATUS[p.status].label)}</span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      <div className="stack">
        {first && (
          <Link className="btn primary lg block" to={`/learn/${cid}/topic/${first.id}`}>
            {t("diag.startFrom", { name: first.name })}
          </Link>
        )}
        {pathId && (
          <Link className="btn lg block" to={`/learn/${cid}/paths/${pathId}`}>
            {t("diag.backPath")}
          </Link>
        )}
        <Link className="btn lg block" to={`/learn/${cid}`}>
          {t("diag.backToday")}
        </Link>
      </div>
      <p className="xsmall muted center">
        {t("diag.disclaimer")}
        {aiDraft && t("diag.aiNote")}
      </p>
    </div>
  );
}
