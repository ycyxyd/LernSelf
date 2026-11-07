import { ChevronRight, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { ChildShell, ErrorBox, Footer, Loading, Mastery, useLoad } from "../components/ui";
import { api } from "../lib/api";
import type { TopicDetail } from "../lib/types";

/** 课程：科目切换、年级选择、按单元列出知识点和掌握度。 */
export function Courses() {
  const { cid = "", subject, grade } = useParams();
  const home = useLoad(() => api.home(cid), [cid]);

  if (!subject || !grade) {
    if (home.loading && !home.data) return <Loading />;
    if (home.error) return <ErrorBox error={home.error} onRetry={home.reload} />;
    const h = home.data;
    const s = h?.subjects[0];
    if (!h || !s) return <Loading />;
    const g = s.grades.some((x) => x.grade === h.child.grade) ? h.child.grade : s.grades[0]?.grade;
    return <Navigate to={`/learn/${cid}/courses/${s.id}/${g}`} replace />;
  }
  return <CoursesBody cid={cid} subject={subject} grade={Number(grade)} childSubjects={home.data?.subjects.map((s) => s.id)} />;
}

function CoursesBody({ cid, subject, grade, childSubjects }: { cid: string; subject: string; grade: number; childSubjects?: string[] }) {
  const nav = useNavigate();
  const subjects = useLoad(() => api.subjects(), []);
  const map = useLoad(() => api.map(cid, subject, grade), [cid, subject, grade]);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<TopicDetail[] | null>(null);
  const [starting, setStarting] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    setHits(null);
    setQ("");
  }, [subject]);

  const list = (subjects.data ?? []).filter((s) => !childSubjects || childSubjects.includes(s.id));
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
        <h1>课程</h1>
        {list.length > 1 && (
          <div className="segmented" role="tablist" aria-label="科目">
            {list.map((s) => (
              <button key={s.id} role="tab" aria-selected={s.id === subject} onClick={() => pickSubject(s.id)}>
                {s.name}
              </button>
            ))}
          </div>
        )}
        <div className="row nowrap">
          <label className="sr-only" htmlFor="grade">
            年级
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
              搜索知识点
            </label>
            <input id="search" placeholder="搜索知识点" value={q} onChange={(e) => setQ(e.target.value)} />
          </form>
        </div>

        {hits && (
          <section className="card flush" aria-label="搜索结果">
            <div className="unit-head">
              <h2 className="grow">搜索结果</h2>
              <button className="btn ghost small" onClick={() => setHits(null)}>
                关闭
              </button>
            </div>
            {hits.length === 0 && <div className="empty">没有找到，换个关键词试试。</div>}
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
        {map.data && map.data.units.length === 0 && <div className="empty">这个年级还没有内容。</div>}
        {map.data?.units.map((u) => {
          const done = u.topics.filter((t) => t.stars >= 2).length;
          const m = u.unit.match(/第\s*\d+\s*单元/);
          const eyebrow = [u.term ? `${u.term}册` : "", m ? m[0].replace(/\s+/g, "") : ""].filter(Boolean).join(" · ");
          const title = u.unit.replace(/^.*?册\s*/, "").replace(/^第\s*\d+\s*单元\s*/, "") || u.unit;
          return (
            <section key={u.unit} className="card flush" aria-label={u.unit}>
              <div className="unit-head">
                <div className="grow">
                  {eyebrow && <div className="xsmall muted">{eyebrow}</div>}
                  <h2>{title}</h2>
                </div>
                <span className="small soft nowrap-text">
                  {done} / {u.topics.length}
                </span>
                <button className="btn small" style={{ minHeight: 36 }} disabled={!!starting} onClick={() => testUnit(u.unit)}>
                  {starting === u.unit ? "准备中" : "测评"}
                </button>
              </div>
              <div className="rows">
                {u.topics.map((t) => (
                  <Link key={t.id} className="r" to={`/learn/${cid}/topic/${t.id}`}>
                    <span className="grow">{t.name}</span>
                    {t.testable ? <Mastery n={t.stars} /> : <span className="xsmall muted">暂无练习</span>}
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </main>
      <Footer />
    </ChildShell>
  );
}
