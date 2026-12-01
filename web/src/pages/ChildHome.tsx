import { BookOpen, ChevronRight, CircleAlert, CirclePlus, Clock, Plus, RefreshCw, Route as RouteIcon, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Avatar, ChildShell, ErrorBox, Footer, Loading, SUBJECT_ICON, greeting, todayLabel, useLoad } from "../components/ui";
import { rememberChildLang, setOverride, t, type Key, type Lang } from "../i18n";
import { applyTheme, rememberChildTheme } from "../lib/theme";
import { api } from "../lib/api";
import type { Home, PathBrief, PlanItem } from "../lib/types";
import { decide3D, readEnv } from "../lib/capability";
import { WorldHome, listViewPreferred, setListView, worldAvailable } from "../world/WorldHome";

const KIND: Record<PlanItem["kind"], { icon: LucideIcon; label: Key; tone: string }> = {
  review: { icon: RefreshCw, label: "kind.review", tone: "good" },
  fix: { icon: CircleAlert, label: "kind.fix", tone: "warn" },
  new: { icon: CirclePlus, label: "kind.new", tone: "" },
};

export const STATUS_KEY: Record<PathBrief["status"], Key> = {
  queued: "pathStatus.queued",
  generating: "pathStatus.generating",
  ready: "pathStatus.ready",
  failed: "pathStatus.failed",
};

export function ChildHome() {
  const { cid = "" } = useParams();
  const { data, error, loading, reload } = useLoad(() => api.home(cid), [cid]);

  // Sprache des Kindes merken und anwenden (falls sie sich im Elternbereich geändert hat)
  useEffect(() => {
    if (data?.child.lang) {
      rememberChildLang(cid, data.child.lang);
      setOverride(data.child.lang as Lang);
    }
  }, [cid, data?.child.lang]);

  // Stufe und Stil merken und anwenden (falls sich Klasse oder Stil geändert haben)
  useEffect(() => {
    if (data?.child.theme) {
      rememberChildTheme(cid, data.child.theme);
      applyTheme(data.child.theme);
    }
  }, [cid, data?.child.theme?.stage, data?.child.theme?.style]);

  // Lernpfade in Arbeit: regelmäßig nachsehen
  const pending = data?.paths.some((p) => p.status === "queued" || p.status === "generating");
  useEffect(() => {
    if (!pending) return;
    const id = setInterval(reload, 4000);
    return () => clearInterval(id);
  }, [pending, reload]);

  const [list, setList] = useState(listViewPreferred);
  const world = !!data && !list && !!data.child.theme && worldAvailable(data.child.theme.stage) && decide3D(readEnv()).use3D;

  return (
    <ChildShell cid={cid}>
      {world && data ? (
        <WorldHome cid={cid} data={data} onList={() => setList(true)} />
      ) : (
        <>
          <main className="page">
            {loading && !data && <Loading />}
            {!!error && !data && <ErrorBox error={error} onRetry={reload} />}
            {data && (
              <>
                {!!data.child.theme && worldAvailable(data.child.theme.stage) && decide3D(readEnv()).use3D && (
                  <button type="button" className="btn small" onClick={() => { setListView(false); setList(false); }}>{t("world.worldView")}</button>
                )}
                <HomeBody cid={cid} data={data} />
              </>
            )}
          </main>
          <Footer />
        </>
      )}
    </ChildShell>
  );
}

export function PathRow({ cid, p }: { cid: string; p: PathBrief }) {
  const busy = p.status === "queued" || p.status === "generating";
  const pct = p.topicCount ? Math.round((p.mastered / p.topicCount) * 100) : 0;
  const I = SUBJECT_ICON[p.subject] ?? RouteIcon;
  return (
    <Link className="list-row" to={`/learn/${cid}/paths/${p.id}`}>
      <span className="icon-box accent">
        <I size={20} strokeWidth={1.8} aria-hidden="true" />
      </span>
      <div className="grow stack tight" style={{ gap: 4 }}>
        <div className="title">{p.title}</div>
        <div className="meta">
          {p.subjectName} · {p.gradeLabel}
          {p.status === "ready" && ` · ${t("path.topicsMastered", { m: p.mastered, n: p.topicCount })}`}
        </div>
        {p.status === "ready" && (
          <div className="bar thin">
            <i style={{ width: `${pct}%` }} />
          </div>
        )}
      </div>
      {p.status !== "ready" && (
        <span className={`chip ${p.status === "failed" ? "bad" : busy ? "accent" : ""}`}>{t(STATUS_KEY[p.status])}</span>
      )}
      <ChevronRight size={18} className="chev" aria-hidden="true" />
    </Link>
  );
}

function HomeBody({ cid, data }: { cid: string; data: Home }) {
  const timeUp = data.dailyMinutes > 0 && data.minutesToday >= data.dailyMinutes;
  const undiagnosed = data.subjects.filter((s) => !data.diagnosed.includes(s.id));
  const acc = data.todayCount ? Math.round((data.todayCorrect / data.todayCount) * 100) : null;
  const progress = data.dailyMinutes > 0
    ? { label: t("home.minutes", { done: data.minutesToday, limit: data.dailyMinutes }), pct: (data.minutesToday / data.dailyMinutes) * 100 }
    : { label: t("home.tasks", { done: data.todayCount, goal: data.dailyGoal }), pct: (data.todayCount / Math.max(1, data.dailyGoal)) * 100 };
  const v = data.vocab;
  const vocabLeft = v ? v.newLeft + v.dueLeft : 0;

  function planHref(p: PlanItem) {
    if (p.kind === "new") return `/learn/${cid}/topic/${p.topic}`;
    return `/learn/${cid}/practice/${p.topic}${p.kind === "review" ? "?ctx=review" : ""}`;
  }

  return (
    <>
      <div className="row between nowrap">
        <div className="page-head">
          <span className="eyebrow">{todayLabel()}</span>
          <h1>{t("greet.with", { greeting: greeting(), name: data.child.nickname })}</h1>
        </div>
        <Link to={`/learn/${cid}/me`} aria-label={t("nav.me")}>
          <Avatar i={data.child.avatar} name={data.child.nickname} />
        </Link>
      </div>

      <section className="card stack loose" aria-label={t("home.progress")}>
        <div className="section-title">
          <h2>{t("home.progress")}</h2>
          <span className="small soft">{progress.label}</span>
        </div>
        <div className="bar">
          <i style={{ width: `${Math.min(100, progress.pct)}%` }} />
        </div>
        <div className="grid stats3">
          <div className="stat">
            <b>{t("home.days", { n: data.streak })}</b>
            <span>{t("home.streak")}</span>
          </div>
          <div className="stat">
            <b>{acc === null ? t("home.noneYet") : `${acc}%`}</b>
            <span>{t("home.accuracy")}</span>
          </div>
          <div className="stat">
            <b>{data.mastered}</b>
            <span>{t("home.mastered")}</span>
          </div>
        </div>
      </section>

      {timeUp ? (
        <div className="notice info" role="status">
          <Clock size={18} aria-hidden="true" />
          <div>{t("home.timeUp")}</div>
        </div>
      ) : (
        <section className="stack" aria-label={t("home.plan")}>
          <h2>{t("home.plan")}</h2>
          {v && (
            <Link className="list-row" to={`/learn/${cid}/words`}>
              <span className="icon-box accent">
                <BookOpen size={20} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <div className="grow">
                <div className="title">{t("home.words")}</div>
                <div className="meta">
                  {vocabLeft
                    ? t("home.wordsLeft", { newLeft: v.newLeft, dueLeft: v.dueLeft, book: v.book })
                    : t("home.wordsDone", { book: v.book })}
                </div>
              </div>
              {vocabLeft ? <span className="chip accent">{t("home.todo")}</span> : <span className="chip good">{t("home.done")}</span>}
            </Link>
          )}
          {data.plan.map((p) => {
            const K = KIND[p.kind];
            return (
              <Link key={p.topic} className="list-row" to={planHref(p)}>
                <span className={`icon-box ${K.tone}`}>
                  <K.icon size={20} strokeWidth={1.8} aria-hidden="true" />
                </span>
                <div className="grow">
                  <div className="title">
                    {t(K.label)} · {p.name}
                  </div>
                  <div className="meta">
                    {p.gradeLabel} · {p.why}
                  </div>
                </div>
                <ChevronRight size={18} className="chev" aria-hidden="true" />
              </Link>
            );
          })}
          {data.plan.length === 0 && !v && (
            <div className="card soft small">{undiagnosed.length ? t("home.emptyDiag") : t("home.emptyDone")}</div>
          )}
        </section>
      )}

      {!timeUp && undiagnosed.length > 0 && (
        <section className="card dark row nowrap">
          <div className="grow stack tight" style={{ gap: 4 }}>
            <h2>{t("home.diagTitle", { subject: undiagnosed[0].name })}</h2>
            <span className="sub small">{t("home.diagSub")}</span>
          </div>
          <Link className="btn light" to={`/learn/${cid}/diagnose?subject=${undiagnosed[0].id}`}>
            {t("home.go")}
          </Link>
        </section>
      )}

      {(data.paths.length > 0 || data.canCreatePaths) && (
        <section className="stack" aria-label={t("home.paths")}>
          <div className="section-title">
            <h2>{t("home.paths")}</h2>
            {data.canCreatePaths && (
              <Link className="small row nowrap" style={{ gap: 4 }} to={`/learn/${cid}/paths/new`}>
                <Plus size={16} aria-hidden="true" /> {t("home.newPath")}
              </Link>
            )}
          </div>
          {data.paths.map((p) => (
            <PathRow key={p.id} cid={cid} p={p} />
          ))}
          {data.paths.length === 0 && (
            <Link className="card stack tight dashed" to={`/learn/${cid}/paths/new`} style={{ color: "inherit" }}>
              <span className="row nowrap" style={{ gap: 8, fontWeight: 600 }}>
                <RouteIcon size={18} aria-hidden="true" style={{ color: "var(--accent)" }} /> {t("home.newPath")}
              </span>
              <span className="small soft">{t("home.pathsEmpty")}</span>
            </Link>
          )}
        </section>
      )}

      {data.subjects.length > 0 && (
        <section className="stack" aria-label={t("home.courses")}>
          <div className="section-title">
            <h2>{t("home.courses")}</h2>
            <Link className="small" to={`/learn/${cid}/courses`}>
              {t("home.allCourses")}
            </Link>
          </div>
          <div className="card flush">
            <div className="rows">
              {data.subjects.map((s) => {
                const I = SUBJECT_ICON[s.id];
                const pct = s.gradeTopics ? Math.round((s.gradeMastered / s.gradeTopics) * 100) : 0;
                const g = s.grades.some((x) => x.grade === data.child.grade) ? data.child.grade : s.grades[s.grades.length - 1]?.grade;
                return (
                  <Link key={s.id} className="r" to={`/learn/${cid}/courses/${s.id}/${g}`}>
                    {I && <I size={18} strokeWidth={1.8} aria-hidden="true" />}
                    <div className="grow stack tight" style={{ gap: 6 }}>
                      <div className="row between">
                        <span>{s.name}</span>
                        <span className="small muted">
                          {s.gradeTopics ? t("home.gradeProgress", { done: s.gradeMastered, total: s.gradeTopics }) : t("home.gradeEmpty")}
                        </span>
                      </div>
                      <div className="bar thin">
                        <i style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
