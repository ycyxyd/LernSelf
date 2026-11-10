import { CircleAlert, ClipboardCheck, Lightbulb, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ErrorBox, Loading, Modal, TopBar, useLoad } from "../components/ui";
import { t, type Key } from "../i18n";
import { ApiError, api } from "../lib/api";
import { gradeLabel, useMeta } from "../lib/meta";
import type { PathDetail } from "../lib/types";
import { STATUS_KEY } from "./ChildHome";
import { UnitList } from "./Courses";

const EXAMPLES: { subject: string; key: Key }[] = [
  { subject: "math", key: "pathNew.ex.math" },
  { subject: "english", key: "pathNew.ex.english" },
  { subject: "german", key: "pathNew.ex.german" },
  { subject: "biology", key: "pathNew.ex.biology" },
];

/** Neuen KI-Lernpfad anlegen. Im Elternbereich (asParent) mit Eltern-Token. */
export function PathNew({ asParent = false, cid: cidProp, onCreated }: {
  asParent?: boolean;
  cid?: string;
  onCreated?: (pid: string) => void;
}) {
  const params = useParams();
  const cid = cidProp ?? params.cid ?? "";
  const nav = useNavigate();
  const { meta } = useMeta();
  const home = useLoad(() => api.home(cid), [cid]);
  const [subject, setSubject] = useState("math");
  const [grade, setGrade] = useState<number | null>(null);
  const [goal, setGoal] = useState("");
  const [basics, setBasics] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (home.data && grade === null) setGrade(home.data.child.grade);
  }, [home.data, grade]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const g = goal.trim();
    if (g.length < 3) return setErr(t("err.goal"));
    setBusy(true);
    setErr("");
    try {
      const p = await api.createPath(cid, { subject, goal: g, grade: grade ?? undefined, basics }, asParent);
      if (onCreated) onCreated(p.id);
      else nav(`/learn/${cid}/paths/${p.id}`, { replace: true });
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  const back = asParent ? `/parent/child/${cid}` : `/learn/${cid}`;
  const disabled = meta && !meta.aiPaths;
  const notAllowed = !asParent && home.data && !home.data.canCreatePaths && !disabled;

  return (
    <div className="no-tabs">
      <TopBar title={t("pathNew.title")} back={back} />
      <main className="page narrow with-bar">
        <div className="page-head">
          <h1>{t("pathNew.head")}</h1>
          <p className="soft small">{t("pathNew.lead")}</p>
        </div>
        {disabled && <div className="notice info"><CircleAlert size={18} aria-hidden="true" /><div>{t("pathNew.disabled")}</div></div>}
        {notAllowed && <div className="notice info"><CircleAlert size={18} aria-hidden="true" /><div>{t("pathNew.notAllowed")}</div></div>}
        {home.loading && !home.data && <Loading />}
        {!!home.error && <ErrorBox error={home.error} onRetry={home.reload} />}
        {meta && home.data && !disabled && !notAllowed && (
          <form className="card stack loose" onSubmit={submit}>
            <div className="field">
              <span className="label">{t("pathNew.subject")}</span>
              <div className="pills">
                {meta.pathSubjects.map((s) => (
                  <button key={s.id} type="button" aria-pressed={s.id === subject} onClick={() => setSubject(s.id)}>
                    {s.name}
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <label htmlFor="pgrade">{t("pathNew.grade")}</label>
              <select id="pgrade" className="input" value={grade ?? ""} onChange={(e) => setGrade(Number(e.target.value))}>
                {meta.grades.map((g) => (
                  <option key={g.grade} value={g.grade}>
                    {g.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="pgoal">{t("pathNew.goal")}</label>
              <textarea id="pgoal" className="input" rows={3} maxLength={300} value={goal}
                placeholder={t("pathNew.goalPh")} onChange={(e) => setGoal(e.target.value)} />
              <span className="xsmall muted">{t("pathNew.privacy")}</span>
            </div>
            <div className="field">
              <span className="label">{t("pathNew.examples")}</span>
              <div className="row" style={{ gap: 8 }}>
                {EXAMPLES.map((x) => (
                  <button key={x.key} type="button" className="chip" style={{ minHeight: 32, cursor: "pointer" }}
                    onClick={() => {
                      setSubject(x.subject);
                      setGoal(t(x.key));
                    }}>
                    {t(x.key)}
                  </button>
                ))}
              </div>
            </div>
            <label className="check">
              <input type="checkbox" checked={basics} onChange={(e) => setBasics(e.target.checked)} />
              <span>
                <b>{t("pathNew.basics")}</b>
                <span className="small muted" style={{ display: "block" }}>{t("pathNew.basicsDesc")}</span>
              </span>
            </label>
            {err && <div className="error">{err}</div>}
            <button className="btn primary lg block" disabled={busy}>
              <Sparkles size={18} aria-hidden="true" /> {busy ? t("pathNew.creating") : t("pathNew.create")}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}

function stageText(p: PathDetail): string {
  if (p.stage === "questions" && p.total) return t("path.stageQuestions", { done: p.done, total: p.total });
  return t("path.stageOutline");
}

export function PathView() {
  const { cid = "", pid = "" } = useParams();
  const nav = useNavigate();
  const { meta } = useMeta();
  const { data: p, error, loading, reload, setData } = useLoad(() => api.path(cid, pid), [cid, pid]);
  const [starting, setStarting] = useState(false);
  const [err, setErr] = useState("");
  const [confirm, setConfirm] = useState(false);
  const pending = p && (p.status === "queued" || p.status === "generating");

  useEffect(() => {
    if (!pending) return;
    const id = setInterval(() => {
      api.path(cid, pid).then(setData).catch(() => {});
    }, 2500);
    return () => clearInterval(id);
  }, [pending, cid, pid, setData]);

  async function test() {
    setStarting(true);
    setErr("");
    try {
      const d = await api.startDiagnosis(cid, { path: pid });
      nav(`/learn/${cid}/diagnose/${d.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setStarting(false);
    }
  }

  async function retry() {
    setErr("");
    try {
      await api.retryPath(cid, pid);
      reload();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  async function remove() {
    try {
      await api.deletePath(cid, pid);
      nav(`/learn/${cid}/courses`, { replace: true });
    } catch (e) {
      setErr((e as Error).message);
      setConfirm(false);
    }
  }

  if (loading && !p) return <Loading />;
  if (error && !p) {
    const gone = error instanceof ApiError && error.status === 404;
    return (
      <div className="no-tabs">
        <TopBar title={t("courses.paths")} back={`/learn/${cid}/courses`} />
        <main className="page narrow with-bar">
          <ErrorBox error={error} onRetry={gone ? undefined : reload} />
        </main>
      </div>
    );
  }
  if (!p) return null;

  const allTopics = p.units.flatMap((u) => u.topics);
  const nextTopic = allTopics.find((x) => x.testable && x.stars < 2);

  return (
    <div className="no-tabs">
      <TopBar title={p.title} sub={`${p.subjectName} · ${p.gradeLabel || gradeLabel(meta, p.grade)}`} back={`/learn/${cid}/courses`} />
      <main className="page with-bar">
        {pending && (
          <section className="card pad-lg stack loose center" role="status" aria-live="polite">
            <div className="spin" style={{ margin: "0 auto" }} />
            <h1 style={{ fontSize: "1.25rem" }}>{t("path.making")}</h1>
            <p className="small soft">{stageText(p)}</p>
            {p.stage === "questions" && p.total > 0 && (
              <div className="bar">
                <i style={{ width: `${(p.done / p.total) * 100}%` }} />
              </div>
            )}
            <p className="xsmall muted">{t("path.makingText")}</p>
            <p className="small">{t("path.goal", { goal: p.goal })}</p>
          </section>
        )}

        {p.status === "failed" && (
          <section className="card stack loose">
            <div className="notice bad">
              <CircleAlert size={18} aria-hidden="true" />
              <div className="stack tight">
                <b>{t("path.failed")}</b>
                <span>{p.error}</span>
              </div>
            </div>
            <p className="small soft">{t("path.goal", { goal: p.goal })}</p>
            <div className="btn-row">
              <button className="btn lg" onClick={() => setConfirm(true)}>
                <Trash2 size={18} aria-hidden="true" /> {t("path.delete")}
              </button>
              {p.errorCode !== "paths.not_school" && (
                <button className="btn primary lg" onClick={retry}>
                  <RefreshCw size={18} aria-hidden="true" /> {t("path.retry")}
                </button>
              )}
            </div>
          </section>
        )}

        {p.status === "ready" && (
          <>
            <div className="page-head">
              <span className="eyebrow">
                {t(STATUS_KEY[p.status])} · {t("path.topicsMastered", { m: p.mastered, n: p.topicCount })}
              </span>
              <h1>{p.title}</h1>
              {p.description && <p className="soft">{p.description}</p>}
            </div>
            <div className="bar">
              <i style={{ width: `${p.topicCount ? (p.mastered / p.topicCount) * 100 : 0}%` }} />
            </div>

            <section className="card row nowrap">
              <span className="icon-box accent">
                <ClipboardCheck size={20} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <div className="grow stack tight" style={{ gap: 2 }}>
                <b>{t("path.test")}</b>
                <span className="small soft">{t("path.testText")}</span>
              </div>
              <button className={`btn ${p.diagnosed ? "" : "primary"}`} disabled={starting} onClick={test}>
                {starting ? t("courses.preparing") : p.diagnosed ? t("path.testAgain") : t("home.go")}
              </button>
            </section>
            {nextTopic && p.diagnosed && (
              <Link className="btn primary lg block" to={`/learn/${cid}/topic/${nextTopic.id}`}>
                <Lightbulb size={18} aria-hidden="true" /> {t("path.continueWith", { name: nextTopic.name })}
              </Link>
            )}
            {err && <ErrorBox error={err} />}
            <UnitList cid={cid} units={p.units} />
            <div className="notice info">
              <Sparkles size={18} aria-hidden="true" />
              <div className="small">{t("path.ai")}</div>
            </div>
            <div className="center">
              <button className="btn ghost small" onClick={() => setConfirm(true)}>
                <Trash2 size={16} aria-hidden="true" /> {t("path.delete")}
              </button>
            </div>
          </>
        )}
        {err && p.status !== "ready" && <ErrorBox error={err} />}
      </main>
      {confirm && (
        <Modal onClose={() => setConfirm(false)} label={t("path.deleteQ")}>
          <h2>{t("path.deleteQ")}</h2>
          <p className="small soft">{t("path.deleteText")}</p>
          <div className="row end">
            <button className="btn ghost" onClick={() => setConfirm(false)}>{t("common.cancel")}</button>
            <button className="btn danger-solid" onClick={remove}>{t("common.delete")}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
