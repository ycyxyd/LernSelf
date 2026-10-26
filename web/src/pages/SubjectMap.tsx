import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ErrorBox, Loading, Stars, SUBJECT_ICON, TopBar, useLoad } from "../components/ui";
import { api } from "../lib/api";
import type { TopicDetail } from "../lib/types";

export function SubjectMapPage() {
  const { cid = "", subject = "math", grade = "1" } = useParams();
  const g = Number(grade);
  const nav = useNavigate();
  const subjects = useLoad(() => api.subjects(), []);
  const map = useLoad(() => api.map(cid, subject, g), [cid, subject, g]);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<TopicDetail[] | null>(null);
  const [starting, setStarting] = useState("");
  const [err, setErr] = useState("");

  const subj = subjects.data?.find((s) => s.id === subject);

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
      const d = await api.startDiagnosis(cid, { subject, grade: g, unit });
      nav(`/learn/${cid}/diagnose/${d.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setStarting("");
    }
  }

  return (
    <>
      <TopBar title={`${SUBJECT_ICON[subject] ?? ""} ${subj?.name ?? ""} 知识地图`} back={`/learn/${cid}`} />
      <main className="page">
        {subj && (
          <div className="seg" role="group" aria-label="选择年级" style={{ marginBottom: 14 }}>
            {subj.grades.map((x) => (
              <button
                key={x.grade}
                aria-pressed={x.grade === g}
                onClick={() => nav(`/learn/${cid}/map/${subject}/${x.grade}`, { replace: true })}
              >
                {x.label}
              </button>
            ))}
          </div>
        )}
        <form onSubmit={search} className="row" style={{ marginBottom: 16, flexWrap: "nowrap" }}>
          <label className="sr-only" htmlFor="search">
            找知识点
          </label>
          <input id="search" className="input" placeholder="找知识点，比如：分数、乘法口诀" value={q}
            onChange={(e) => setQ(e.target.value)} />
          <button className="btn">搜索</button>
        </form>
        {hits && (
          <div className="card soft" style={{ marginBottom: 18 }}>
            <div className="row between">
              <h3 style={{ margin: 0 }}>搜索结果</h3>
              <button className="btn ghost tiny" onClick={() => setHits(null)}>
                关闭
              </button>
            </div>
            {hits.length === 0 && <p className="muted">没有找到，换个词试试。</p>}
            <div className="stack" style={{ marginTop: 8 }}>
              {hits.map((h) => (
                <Link key={h.id} to={`/learn/${cid}/topic/${h.id}`} className="row between" style={{ color: "inherit" }}>
                  <span>
                    <b>{h.name}</b> <span className="muted tiny">{h.gradeLabel} · {h.unit}</span>
                  </span>
                  <span aria-hidden="true">→</span>
                </Link>
              ))}
            </div>
          </div>
        )}
        {err && <ErrorBox error={err} />}
        {map.loading && <Loading />}
        {!!map.error && <ErrorBox error={map.error} onRetry={map.reload} />}
        {map.data && map.data.units.length === 0 && <div className="empty">这个年级还没有内容。</div>}
        {map.data?.units.map((u) => {
          const done = u.topics.filter((t) => t.stars >= 2).length;
          return (
            <section key={u.unit} className="unit card">
              <div className="unit-head">
                <h3 style={{ margin: 0, flex: 1, minWidth: 200 }}>{u.unit.replace(/^.*?册\s*/, "") || u.unit}</h3>
                <span className="chip">
                  {done}/{u.topics.length}
                </span>
                <button className="btn" disabled={!!starting} onClick={() => testUnit(u.unit)}>
                  {starting === u.unit ? "准备中…" : "🔍 测一测"}
                </button>
              </div>
              <div className="trail">
                {u.topics.map((t) => (
                  <Link
                    key={t.id}
                    to={`/learn/${cid}/topic/${t.id}`}
                    className={`stone ${!t.testable ? "empty" : t.stars >= 3 ? "done" : t.stars >= 1 ? "mid" : ""}`}
                    style={{ color: "inherit", textDecoration: "none" }}
                  >
                    <span className="name">{t.name}</span>
                    {t.testable ? <Stars n={t.stars} /> : <span className="tiny">暂无练习</span>}
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </main>
    </>
  );
}
