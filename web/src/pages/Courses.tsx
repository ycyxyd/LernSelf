import { ChevronRight, Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { ChildShell, ErrorBox, Footer, Loading, Mastery, useLoad } from "../components/ui";
import { t } from "../i18n";
import { api } from "../lib/api";
import type { Home, MapTopic, TopicDetail } from "../lib/types";
import { PathRow } from "./ChildHome";

/** Lernen: KI-Lernpfade oben, darunter die Kurse aus den Inhaltspaketen (Fach, Klasse, Einheiten). */
export function Courses() {
  const { cid = "", subject, grade } = useParams();
  const home = useLoad(() => api.home(cid), [cid]);

  if (home.loading && !home.data) return <Loading />;
  if (home.error && !home.data) return <ErrorBox error={home.error} onRetry={home.reload} />;
  const h = home.data;
  if (!h) return <Loading />;
  if (!subject || !grade) {
    const s = h.subjects[0];
    if (s) {
      const g = s.grades.some((x) => x.grade === h.child.grade) ? h.child.grade : s.grades[s.grades.length - 1]?.grade;
      return <Navigate to={`/learn/${cid}/courses/${s.id}/${g}`} replace />;
    }
  }
  return <CoursesBody cid={cid} home={h} subject={subject} grade={grade ? Number(grade) : undefined} />;
}

export function UnitList({ cid, units, onTest, starting }: {
  cid: string;
  units: { unit: string; term: string; topics: MapTopic[] }[];
  onTest?: (unit: string) => void;
  starting?: string;
}) {
  return (
    <>
      {units.map((u) => {
        const done = u.topics.filter((x) => x.stars >= 2).length;
        // chinesische Einheiten heißen „三年级上册 第2单元 …“: Reihenfolge oben klein, Titel groß
        const m = u.unit.match(/第\s*\d+\s*单元/);
        const eyebrow = [u.term && /[上下]/.test(u.term) ? `${u.term}册` : "", m ? m[0].replace(/\s+/g, "") : ""]
          .filter(Boolean).join(" · ");
        const title = u.unit.replace(/^.*?册\s*/, "").replace(/^第\s*\d+\s*单元\s*/, "") || u.unit;
        const grades = [...new Set(u.topics.map((x) => x.gradeLabel).filter(Boolean))];
        return (
          <section key={u.unit} className="card flush" aria-label={u.unit}>
            <div className="unit-head">
              <div className="grow">
                {(eyebrow || grades.length > 0) && <div className="xsmall muted">{eyebrow || grades.join(" · ")}</div>}
                <h2>{title}</h2>
              </div>
              <span className="small soft nowrap-text">{t("courses.unitProgress", { done, n: u.topics.length })}</span>
              {onTest && (
                <button className="btn small" style={{ minHeight: 36 }} disabled={!!starting} onClick={() => onTest(u.unit)}>
                  {starting === u.unit ? t("courses.preparing") : t("courses.test")}
                </button>
              )}
            </div>
            <div className="rows">
              {u.topics.map((x) => (
                <Link key={x.id} className="r" to={`/learn/${cid}/topic/${x.id}`}>
                  <span className="grow">{x.name}</span>
                  {x.testable ? <Mastery n={x.stars} /> : <span className="xsmall muted">{t("courses.noPractice")}</span>}
                </Link>
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}

function CoursesBody({ cid, home, subject, grade }: { cid: string; home: Home; subject?: string; grade?: number }) {
  const nav = useNavigate();
  const subjects = useLoad(() => api.subjects(), []);
  const map = useLoad(() => (subject && grade ? api.map(cid, subject, grade) : Promise.resolve(null)), [cid, subject, grade]);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<TopicDetail[] | null>(null);
  const [starting, setStarting] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    setHits(null);
    setQ("");
  }, [subject]);

  const childSubjects = home.subjects.map((s) => s.id);
  const list = (subjects.data ?? []).filter((s) => childSubjects.includes(s.id));
  const subj = subjects.data?.find((s) => s.id === subject);

  function pickSubject(id: string) {
    const s = subjects.data?.find((x) => x.id === id);
    if (!s) return;
    const g = s.grades.some((x) => x.grade === grade) ? grade : s.grades[0]?.grade;
    nav(`/learn/${cid}/courses/${id}/${g}`, { replace: true });
  }

  async function search(e: React.FormEvent) {
    e.preventDefault();
    if (!q.trim()) return setHits(null);
    try {
      setHits(await api.search(q.trim(), subject));
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  async function testUnit(unit: string) {
    if (!subject || !grade) return;
    setStarting(unit);
    setErr("");
    try {
      const d = await api.startDiagnosis(cid, { subject, grade, unit });
      nav(`/learn/${cid}/diagnose/${d.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setStarting("");
    }
  }

  return (
    <ChildShell cid={cid}>
      <main className="page">
        <h1>{t("courses.title")}</h1>
        <section className="card soft stack" aria-label={t("courses.scopeTitle")}>
          <h2>{t("courses.scopeTitle")}</h2>
          <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
            <li>{t("courses.scopeMath")}</li>
            <li>{t("courses.scopeWords")}</li>
            <li>{t("courses.scopePaths")}</li>
          </ul>
          {home.canCreatePaths && (
            <Link className="btn small" to={`/learn/${cid}/paths/new`}>{t("courses.otherSubject")}</Link>
          )}
        </section>

        {(home.paths.length > 0 || home.canCreatePaths) && (
          <section className="stack" aria-label={t("courses.paths")}>
            <div className="section-title">
              <h2>{t("courses.paths")}</h2>
              {home.canCreatePaths && (
                <Link className="small row nowrap" style={{ gap: 4 }} to={`/learn/${cid}/paths/new`}>
                  <Plus size={16} aria-hidden="true" /> {t("courses.newPath")}
                </Link>
              )}
            </div>
            {home.paths.map((p) => (
              <PathRow key={p.id} cid={cid} p={p} />
            ))}
            {home.paths.length === 0 && <p className="small soft">{t("home.pathsEmpty")}</p>}
          </section>
        )}

        {subject && grade && (
          <>
            <h2 style={{ marginTop: 8 }}>{t("courses.packs")}</h2>
            {list.length > 1 && (
              <div className="segmented" role="tablist" aria-label={t("courses.subject")}>
                {list.map((s) => (
                  <button key={s.id} role="tab" aria-selected={s.id === subject} onClick={() => pickSubject(s.id)}>
                    {s.name}
                  </button>
                ))}
              </div>
            )}
            <div className="row nowrap">
              <label className="sr-only" htmlFor="grade">
                {t("courses.grade")}
              </label>
              {subj && (
                <select id="grade" className="input" style={{ width: "auto", minHeight: 44 }} value={grade}
                  onChange={(e) => nav(`/learn/${cid}/courses/${subject}/${e.target.value}`, { replace: true })}>
                  {subj.grades.map((g) => (
                    <option key={g.grade} value={g.grade}>
                      {g.label}
                    </option>
                  ))}
                </select>
              )}
              <form onSubmit={search} className="input-wrap grow" role="search">
                <Search size={16} aria-hidden="true" style={{ color: "var(--text-4)" }} />
                <label className="sr-only" htmlFor="search">
                  {t("courses.search")}
                </label>
                <input id="search" placeholder={t("courses.search")} value={q} onChange={(e) => setQ(e.target.value)} />
              </form>
            </div>

            {hits && (
              <section className="card flush" aria-label={t("courses.results")}>
                <div className="unit-head">
                  <h2 className="grow">{t("courses.results")}</h2>
                  <button className="btn ghost small" onClick={() => setHits(null)}>
                    {t("common.close")}
                  </button>
                </div>
                {hits.length === 0 && <div className="empty">{t("courses.noHits")}</div>}
                <div className="rows">
                  {hits.map((h) => (
                    <Link key={h.id} className="r" to={`/learn/${cid}/topic/${h.id}`}>
                      <div className="grow">
                        <div>{h.name}</div>
                        <div className="xsmall muted">
                          {h.gradeLabel} · {h.unit}
                        </div>
                      </div>
                      <ChevronRight size={18} aria-hidden="true" style={{ color: "var(--muted-icon)" }} />
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {err && <ErrorBox error={err} />}
            {map.loading && !map.data && <Loading />}
            {!!map.error && <ErrorBox error={map.error} onRetry={map.reload} />}
            {map.data && map.data.units.length === 0 && <div className="empty">{t("courses.empty")}</div>}
            {map.data && <UnitList cid={cid} units={map.data.units} onTest={testUnit} starting={starting} />}
          </>
        )}
      </main>
      <Footer />
    </ChildShell>
  );
}
