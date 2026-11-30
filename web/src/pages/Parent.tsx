import { Plus, Sparkles, TriangleAlert } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { PinPad } from "../components/PinPad";
import { AVATAR_COLORS, Avatar, ErrorBox, Footer, LangSwitch, Loading, Modal, useLoad } from "../components/ui";
import { LANG_NAMES, LANGS, fmtDate, fmtDateTime, locale, rememberChildLang, t, useLang, type Key, type Lang } from "../i18n";
import { api, onSessionChange, session } from "../lib/api";
import { gradeLabel, useMeta } from "../lib/meta";
import type { ChildBrief, ChildSettings, Family, Report, Subject } from "../lib/types";
import { STATUS_KEY } from "./ChildHome";
import { PathNew } from "./Paths";

function ParentGate({ children }: { children: ReactNode }) {
  const nav = useNavigate();
  const [, setTick] = useState(0);
  useLang();
  useEffect(() => onSessionChange(() => setTick((x) => x + 1)), []);
  if (!session.parent)
    return (
      <>
        <main className="page narrow" />
        <PinPad onClose={() => nav("/")} onOk={() => setTick((x) => x + 1)} />
      </>
    );
  return <>{children}</>;
}

function download(name: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Parent() {
  return (
    <ParentGate>
      <ParentEntry />
    </ParentGate>
  );
}

export function ParentChild() {
  return (
    <ParentGate>
      <ParentDashboard />
    </ParentGate>
  );
}

export function ParentNewPath() {
  const { cid = "" } = useParams();
  const nav = useNavigate();
  return (
    <ParentGate>
      <PathNew asParent cid={cid} onCreated={() => nav(`/parent/child/${cid}/paths`, { replace: true })} />
    </ParentGate>
  );
}

/** /parent: mit Kindern zum ersten Kind, sonst zuerst eins anlegen. */
function ParentEntry() {
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const fam = useLoad(() => api.family(), []);
  const [adding, setAdding] = useState(sp.get("add") === "1");
  if (fam.loading && !fam.data) return <Loading />;
  if (fam.error) return <main className="page"><ErrorBox error={fam.error} onRetry={fam.reload} /></main>;
  const f = fam.data!;
  if (f.children.length && !adding) return <Navigate to={`/parent/child/${f.children[0].id}`} replace />;
  return (
    <>
      <ParentHeader family={f} />
      <main className="page wide">
        <section className="card pad-lg stack loose" style={{ maxWidth: 560 }}>
          <div className="page-head">
            <h1>{t("parent.firstTitle")}</h1>
            <p className="soft small">{t("parent.firstText")}</p>
          </div>
          <button className="btn primary lg" onClick={() => setAdding(true)}>
            {t("parent.add")}
          </button>
        </section>
        <AccountSection family={f} />
      </main>
      {adding && (
        <ChildForm onClose={() => setAdding(false)} onSaved={(c) => {
          setAdding(false);
          nav(`/parent/child/${c.id}`, { replace: true });
        }} />
      )}
    </>
  );
}

function ParentHeader({ family, cid, section, onAdd }: { family: Family; cid?: string; section?: string; onAdd?: () => void }) {
  const nav = useNavigate();
  const { meta } = useMeta();
  return (
    <header className="topbar wide" style={{ background: "var(--surface)", borderBottom: "1px solid var(--line)" }}>
      <div className="topbar-inner" style={{ flexWrap: "wrap", gap: 12 }}>
        <Link to="/" className="row nowrap" style={{ gap: 10, color: "var(--text)" }} aria-label={t("parent.backToLearning")}>
          <span className="brand-mark">L</span>
          <b>LernSelf</b>
          <span className="small muted">{t("parent.center")}</span>
        </Link>
        <div className="grow" />
        {family.children.length > 0 && cid && (
          <>
            <label htmlFor="child-sel" className="small soft">
              {t("parent.child")}
            </label>
            <select id="child-sel" className="input" style={{ width: "auto", minHeight: 40 }} value={cid}
              onChange={(e) => nav(`/parent/child/${e.target.value}${section && section !== "overview" ? `/${section}` : ""}`)}>
              {family.children.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nickname} · {gradeLabel(meta, c.grade)}
                </option>
              ))}
            </select>
          </>
        )}
        {onAdd && family.children.length < 6 && (
          <button className="btn" style={{ minHeight: 40 }} onClick={onAdd}>
            {t("parent.add")}
          </button>
        )}
        <button className="btn" style={{ minHeight: 40 }} onClick={() => {
          session.setParent(null);
          nav("/");
        }}>
          {t("parent.lock")}
        </button>
      </div>
    </header>
  );
}

const NAV = ["overview", "vocab", "paths", "weak", "diag", "ai", "rules", "profile", "account"] as const;

function ParentDashboard() {
  const { cid = "", section = "overview" } = useParams();
  const nav = useNavigate();
  const loc = useLocation();
  const fam = useLoad(() => api.family(), []);
  const rep = useLoad(() => api.report(cid), [cid]);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);

  // alte Adressen mit #abschnitt auf die eigene Seite umleiten
  const hash = loc.hash.replace("#", "");
  const legacy = (NAV as readonly string[]).includes(hash) ? hash : null;

  // Lernpfade in Arbeit: Bericht regelmäßig neu laden
  const pending = rep.data?.paths.some((p) => p.status === "queued" || p.status === "generating");
  useEffect(() => {
    if (!pending) return;
    const id = setInterval(() => api.report(cid).then(rep.setData).catch(() => {}), 4000);
    return () => clearInterval(id);
  }, [pending, cid, rep.setData]);

  useEffect(() => {
    document.title = `${t(`pnav.${section}` as Key)} · ${t("parent.center")} · LernSelf`;
  }, [section]);

  if (legacy) return <Navigate to={`/parent/child/${cid}/${legacy}`} replace />;
  if (!(NAV as readonly string[]).includes(section)) return <Navigate to={`/parent/child/${cid}`} replace />;
  if ((rep.loading && !rep.data) || (fam.loading && !fam.data)) return <Loading />;
  if (rep.error && !rep.data) return <main className="page"><ErrorBox error={rep.error} onRetry={rep.reload} /></main>;
  const r = rep.data!;
  const f = fam.data!;
  const base = `/parent/child/${cid}`;

  return (
    <>
      <ParentHeader family={f} cid={cid} section={section} onAdd={() => setAdding(true)} />
      <main className="page wide">
        <div className="parent-layout">
          <nav className="parent-nav" aria-label={t("parent.nav")}>
            {NAV.map((id) => (
              <NavLink key={id} to={id === "overview" ? base : `${base}/${id}`} end
                className={({ isActive }) => (isActive ? "active" : "")}>
                {t(`pnav.${id}`)}
              </NavLink>
            ))}
          </nav>
          <div className="parent-content">
            {section === "overview" && <Overview r={r} />}
            {section === "vocab" && <VocabSection r={r} />}
            {section === "paths" && <PathsSection r={r} cid={cid} family={f} onChanged={rep.reload} />}
            {section === "weak" && <WeakSection r={r} />}
            {section === "diag" && <DiagSection r={r} />}
            {section === "ai" && <AiSection r={r} family={f} onFamily={fam.reload} />}
            {section === "rules" && <RulesSection r={r} cid={cid} onSaved={(s) => rep.setData({ ...r, settings: { ...r.settings, ...s } })} />}
            {section === "profile" && (
              <section id="profile" className="card stack">
                <h2>{t("prof.title")}</h2>
                <div className="row between">
                  <div className="row nowrap">
                    <Avatar i={r.child.avatar} name={r.child.nickname} />
                    <div>
                      <div style={{ fontWeight: 600 }}>{r.child.nickname}</div>
                      <div className="small muted">
                        {[r.gradeLabel, r.schoolText, LANG_NAMES[(r.child.lang as Lang) ?? "de"]].filter(Boolean).join(" · ")}
                      </div>
                    </div>
                  </div>
                  <button className="btn" onClick={() => setEditing(true)}>
                    {t("prof.edit")}
                  </button>
                </div>
                <DeleteChild cid={cid} name={r.child.nickname} onDeleted={() => nav("/parent")} />
              </section>
            )}
            {section === "account" && <AccountSection family={f} />}
          </div>
        </div>
      </main>
      <Footer />
      {adding && (
        <ChildForm onClose={() => setAdding(false)} onSaved={(c) => {
          setAdding(false);
          fam.reload();
          nav(`/parent/child/${c.id}`);
        }} />
      )}
      {editing && (
        <ChildForm child={{ ...r.child, settings: r.settings }} onClose={() => setEditing(false)} onSaved={() => {
          setEditing(false);
          rep.reload();
          fam.reload();
        }} />
      )}
    </>
  );
}

function Overview({ r }: { r: Report }) {
  const acc = r.weekTotal ? Math.round((r.weekCorrect / r.weekTotal) * 100) : null;
  const limit = r.settings.dailyMinutes ?? 0;
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const hit = r.week.find((w) => w.day === local);
    return { label: d.toLocaleDateString(locale(), { weekday: "short" }), total: hit?.total ?? 0, correct: hit?.correct ?? 0 };
  });
  const max = Math.max(1, ...days.map((d) => d.total));
  return (
    <>
      <div id="overview" className="page-head">
        <h1>{t("parent.overview", { name: r.child.nickname })}</h1>
        <span className="small muted">{t("parent.last7")}</span>
      </div>
      <div className="grid kpis">
        <div className="card kpi">
          <span className="label">{t("kpi.today")}</span>
          <span className="value">{t("kpi.minutes", { n: r.minutesToday })}</span>
          <span className="note">{limit ? t("kpi.limit", { n: limit }) : t("kpi.noLimit")}</span>
        </div>
        <div className="card kpi">
          <span className="label">{t("kpi.week")}</span>
          <span className="value">{t("kpi.tasks", { n: r.weekTotal })}</span>
          <span className="note">{acc === null ? t("kpi.noData") : t("kpi.accuracy", { n: acc })}</span>
        </div>
        <div className="card kpi">
          <span className="label">{t("kpi.words")}</span>
          <span className="value">{t("kpi.newWords", { n: r.vocab?.weekNew ?? 0 })}</span>
          <span className="note">{t("kpi.reviews", { n: r.vocab ? r.vocab.weekReviews - r.vocab.weekNew : 0 })}</span>
        </div>
        <div className="card kpi">
          <span className="label">{t("kpi.streak")}</span>
          <span className="value">{t("kpi.days", { n: r.streak })}</span>
          <span className="note">{t("kpi.streakNote")}</span>
        </div>
      </div>
      <section className="card stack loose" aria-label={t("chart.title")}>
        <div className="section-title">
          <h2>{t("chart.title")}</h2>
          <div className="legend">
            <span><i style={{ background: "var(--chart-1)" }} />{t("chart.tasks")}</span>
            <span><i style={{ background: "var(--accent)" }} />{t("chart.correct")}</span>
          </div>
        </div>
        <div className="chart" role="img" aria-label={t("chart.aria", { list: days.map((d) => `${d.label} ${d.total}`).join(", ") })}>
          {days.map((d, i) => (
            <div key={i} className="col">
              <span className="num">{d.total || ""}</span>
              <div className="bar-v" style={{ height: `${(d.total / max) * 130}px` }}>
                <i style={{ height: d.total ? `${(d.correct / d.total) * 100}%` : 0 }} />
              </div>
              <span className="lbl">{d.label}</span>
            </div>
          ))}
        </div>
      </section>
      <section className="card stack">
        <h2>{t("subj.title")}</h2>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{t("subj.subject")}</th>
                <th className="num">{t("subj.practiced")}</th>
                <th className="num">{t("subj.mastered")}</th>
                <th className="num">{t("subj.weak")}</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(r.subjects).map(([id, s]) => (
                <tr key={id}>
                  <td>{s.name}</td>
                  <td className="num">{s.practiced}</td>
                  <td className="num">{s.mastered}</td>
                  <td className="num">{s.weak}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function VocabSection({ r }: { r: Report }) {
  const v = r.vocab;
  if (!v) return <section id="vocab" className="card"><h2>{t("pnav.vocab")}</h2><p className="small muted">{t("pv.none")}</p></section>;
  const pct = (v.totals.inBook / Math.max(1, v.book.count)) * 100;
  return (
    <section id="vocab" className="card stack loose">
      <div className="section-title">
        <h2>{t("pnav.vocab")}</h2>
        <span className="small muted">{t("words.perDay", { n: v.dailyNew })}</span>
      </div>
      <div className="grid stats3">
        <div className="stat"><b>{v.totals.learned}</b><span>{t("words.learned")}</span></div>
        <div className="stat"><b>{v.totals.mastered}</b><span>{t("words.mastered")}</span></div>
        <div className="stat"><b>{v.totals.wrong}</b><span>{t("words.wrong")}</span></div>
      </div>
      <div className="stack tight">
        <div className="row between small soft">
          <span>{v.book.name}</span>
          <span>{v.totals.inBook} / {v.book.count}</span>
        </div>
        <div className="bar"><i style={{ width: `${pct}%` }} /></div>
      </div>
      {v.recentWrong.length > 0 && <p className="small soft">{t("pv.oftenWrong", { list: v.recentWrong.slice(0, 6).join(", ") })}</p>}
    </section>
  );
}

function PathsSection({ r, cid, family, onChanged }: { r: Report; cid: string; family: Family; onChanged: () => void }) {
  const { meta } = useMeta();
  const nav = useNavigate();
  const [confirm, setConfirm] = useState<{ id: string; title: string } | null>(null);
  const [err, setErr] = useState("");
  const canCreate = !!meta?.aiPaths && family.settings.aiTutor;
  async function remove(pid: string) {
    try {
      await api.deletePath(cid, pid);
      setConfirm(null);
      onChanged();
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  return (
    <section id="paths" className="card stack loose">
      <div className="section-title">
        <h2>{t("pp.title")}</h2>
        {canCreate && (
          <button className="btn small" onClick={() => nav(`/parent/child/${cid}/paths/new`)}>
            <Plus size={16} aria-hidden="true" /> {t("pp.new")}
          </button>
        )}
      </div>
      {r.paths.length === 0 ? (
        <p className="small muted">{t("pp.none")}</p>
      ) : (
        <div className="rows">
          {r.paths.map((p) => (
            <div key={p.id} className="r">
              <Sparkles size={18} strokeWidth={1.8} aria-hidden="true" style={{ color: "var(--accent)" }} />
              <div className="grow">
                <div style={{ fontWeight: 600 }}>{p.title}</div>
                <div className="xsmall muted">
                  {p.subjectName} · {p.gradeLabel} · {fmtDate(p.createdAt)} · {p.createdBy === "parent" ? t("pp.byParent") : t("pp.byChild")}
                  {p.status === "ready" && ` · ${t("path.topicsMastered", { m: p.mastered, n: p.topicCount })}`}
                </div>
                <div className="xsmall soft">{t("path.goal", { goal: p.goal })}</div>
                {p.status === "failed" && <div className="xsmall" style={{ color: "var(--bad)" }}>{p.error}</div>}
              </div>
              {p.status !== "ready" && <span className={`chip ${p.status === "failed" ? "bad" : "accent"}`}>{t(STATUS_KEY[p.status])}</span>}
              <button className="btn small ghost" onClick={() => setConfirm({ id: p.id, title: p.title })}>{t("common.delete")}</button>
            </div>
          ))}
        </div>
      )}
      <p className="xsmall muted">{t("pp.note")}</p>
      {err && <div className="error">{err}</div>}
      {confirm && (
        <Modal onClose={() => setConfirm(null)} label={t("path.deleteQ")}>
          <h2>{t("path.deleteQ")}</h2>
          <p className="small soft"><b>{confirm.title}</b>. {t("path.deleteText")}</p>
          <div className="row end">
            <button className="btn ghost" onClick={() => setConfirm(null)}>{t("common.cancel")}</button>
            <button className="btn danger-solid" onClick={() => remove(confirm.id)}>{t("common.delete")}</button>
          </div>
        </Modal>
      )}
    </section>
  );
}

function WeakSection({ r }: { r: Report }) {
  return (
    <section id="weak" className="card stack">
      <h2>{t("weak.title")}</h2>
      {r.weak.length === 0 ? (
        <p className="small muted">{t("weak.none")}</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{t("weak.topic")}</th>
                <th>{t("weak.grade")}</th>
                <th className="num">{t("weak.level")}</th>
                <th className="num">{t("weak.done")}</th>
              </tr>
            </thead>
            <tbody>
              {r.weak.map((w) => (
                <tr key={w.id}>
                  <td>
                    {w.name}
                    {w.path && <span className="xsmall muted"> · {t("weak.path")}</span>}
                  </td>
                  <td className="soft">{w.gradeLabel}</td>
                  <td className="num" style={{ color: w.p < 0.4 ? "var(--bad)" : "var(--warn)" }}>{Math.round(w.p * 100)}%</td>
                  <td className="num">{t("weak.n", { n: w.attempts })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function DiagSection({ r }: { r: Report }) {
  return (
    <section id="diag" className="card stack">
      <h2>{t("pd.title")}</h2>
      {r.diagnoses.length === 0 ? (
        <p className="small muted">{t("pd.none")}</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{t("pd.date")}</th>
                <th>{t("pd.range")}</th>
                <th>{t("pd.result")}</th>
                <th>{t("pd.roots")}</th>
              </tr>
            </thead>
            <tbody>
              {r.diagnoses.map((d) => (
                <tr key={d.id}>
                  <td className="nowrap-text">{fmtDate(d.createdAt)}</td>
                  <td>{d.title}</td>
                  <td className="nowrap-text">{d.done ? t("pd.counts", { m: d.counts.mastered, w: d.counts.weak }) : t("pd.open")}</td>
                  <td>{d.roots.map((x) => x.name).join(", ") || t("common.none")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function AiSection({ r, family, onFamily }: { r: Report; family: Family; onFamily: () => void }) {
  const { meta } = useMeta();
  const [err, setErr] = useState("");
  async function set(patch: { aiTutor?: boolean; childPaths?: boolean }) {
    try {
      await api.familySettings(patch);
      onFamily();
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  const req: Record<string, string> = { "[explain]": t("ai.reqExplain"), "[hint]": t("ai.reqHint") };
  return (
    <section id="ai" className="card stack loose">
      <div className="section-title">
        <h2>{t("ai.title")}</h2>
        <span className="small muted">
          {t("ai.stats", { today: r.tutor.today, limit: r.tutor.limit, days: meta?.tutorLogDays ?? 90 })}
        </span>
      </div>
      <label className="check">
        <input type="checkbox" checked={family.settings.aiTutor} onChange={(e) => set({ aiTutor: e.target.checked })} />
        <span>
          <b>{t("ai.allow")}</b>
          <span className="small muted" style={{ display: "block" }}>
            {meta?.tutorBackend === "offline" && !meta?.aiPaths
              ? t("ai.offline")
              : t("ai.online", { backend: [meta?.tutorBackend, meta?.pathsBackend].filter((x, i, a) => x && x !== "offline" && a.indexOf(x) === i).join(", ") })}
            {" "}{t("ai.family")}
          </span>
        </span>
      </label>
      {meta?.aiPaths && (
        <label className="check">
          <input type="checkbox" checked={family.settings.childPaths} disabled={!family.settings.aiTutor}
            onChange={(e) => set({ childPaths: e.target.checked })} />
          <span>
            <b>{t("ai.childPaths")}</b>
            <span className="small muted" style={{ display: "block" }}>{t("ai.childPathsDesc")}</span>
          </span>
        </label>
      )}
      {err && <div className="error">{err}</div>}
      {r.tutor.flagged.length > 0 && (
        <div className="notice">
          <TriangleAlert size={18} aria-hidden="true" />
          <div>{t("ai.flagged", { n: r.tutor.flagged.length })}</div>
        </div>
      )}
      {r.tutor.recent.length === 0 ? (
        <p className="small muted">{t("ai.none")}</p>
      ) : (
        <div className="log">
          {r.tutor.recent.map((x, i) => (
            <div key={i} className={`item ${x.flagged ? "flag" : ""}`}>
              <span className="who">{x.role === "child" ? r.child.nickname : t("tutor.name")}</span>
              <span className="grow">
                {req[x.content] ?? x.content}
                <span className="xsmall muted" style={{ display: "block" }}>{fmtDateTime(x.created_at)}</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function RulesSection({ r, cid, onSaved }: { r: Report; cid: string; onSaved: (s: Partial<ChildSettings>) => void }) {
  const [msg, setMsg] = useState("");
  async function set(patch: Partial<ChildSettings>) {
    try {
      await api.patchChild(cid, patch);
      onSaved(patch);
      setMsg(t("common.saved"));
      setTimeout(() => setMsg(""), 1500);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }
  const v = r.vocab;
  return (
    <section id="rules" className="card stack loose">
      <div className="section-title">
        <h2>{t("rules.title")}</h2>
        {msg && <span className="small soft" role="status">{msg}</span>}
      </div>
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))" }}>
        <div className="field">
          <label htmlFor="mins">{t("rules.maxTime")}</label>
          <select id="mins" className="input" value={r.settings.dailyMinutes ?? 30} onChange={(e) => set({ dailyMinutes: Number(e.target.value) })}>
            {[0, 15, 20, 30, 45, 60, 90].map((n) => (
              <option key={n} value={n}>{n === 0 ? t("rules.unlimited") : t("rules.min", { n })}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="goal">{t("rules.goal")}</label>
          <select id="goal" className="input" value={r.settings.dailyGoal ?? 10} onChange={(e) => set({ dailyGoal: Number(e.target.value) })}>
            {[5, 10, 15, 20, 30].map((n) => (
              <option key={n} value={n}>{t("rules.tasks", { n })}</option>
            ))}
          </select>
        </div>
        {v && (
          <>
            <div className="field">
              <label htmlFor="vdaily">{t("rules.newWords")}</label>
              <select id="vdaily" className="input" value={v.dailyNew} onChange={(e) => set({ vocabDaily: Number(e.target.value) })}>
                {[0, 5, 10, 15, 20, 30].map((n) => (
                  <option key={n} value={n}>{n === 0 ? t("rules.reviewOnly") : t("rules.words", { n })}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="vbook">{t("rules.book")}</label>
              <select id="vbook" className="input" value={v.book.id} onChange={(e) => set({ vocabBook: e.target.value })}>
                {v.books.map((b) => (
                  <option key={b.id} value={b.id}>{t("rules.bookOpt", { name: b.name, n: b.count })}</option>
                ))}
              </select>
            </div>
          </>
        )}
      </div>
      <p className="xsmall muted">{t("rules.note")}</p>
    </section>
  );
}

function AccountSection({ family }: { family: Family }) {
  const nav = useNavigate();
  const [pinOpen, setPinOpen] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [err, setErr] = useState("");
  async function exportAll() {
    try {
      download("lernself-family.json", await api.exportFamily());
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  return (
    <section id="account" className="card stack">
      <h2>{t("acc.title")}</h2>
      <div>
        <div className="setting-row">
          <div>
            <div style={{ fontWeight: 600 }}>{t("acc.lang")}</div>
            <div className="desc">{t("acc.langDesc")}</div>
          </div>
          <LangSwitch />
        </div>
        <div className="setting-row">
          <div>
            <div style={{ fontWeight: 600 }}>{t("acc.pin")}</div>
            <div className="desc">{t("acc.pinDesc")}</div>
          </div>
          <button className="btn" onClick={() => setPinOpen(true)}>{t("acc.pinChange")}</button>
        </div>
        <div className="setting-row">
          <div>
            <div style={{ fontWeight: 600 }}>{t("acc.export")}</div>
            <div className="desc">{t("acc.exportDesc", { email: family.email })}</div>
          </div>
          <button className="btn" onClick={exportAll}>{t("acc.exportBtn")}</button>
        </div>
        <div className="setting-row">
          <div>
            <div style={{ fontWeight: 600 }}>{t("acc.device")}</div>
            <div className="desc">{t("acc.deviceDesc")}</div>
          </div>
          <div className="row">
            <Link className="btn ghost" to="/server">{t("welcome.serverSettings")}</Link>
            <button className="btn" onClick={() => {
              session.logout();
              nav("/welcome");
            }}>{t("acc.logout")}</button>
          </div>
        </div>
        <div className="setting-row">
          <div>
            <div style={{ fontWeight: 600 }}>{t("acc.del")}</div>
            <div className="desc">{t("acc.delDesc")}</div>
          </div>
          <button className="btn danger" onClick={() => setDelOpen(true)}>{t("acc.del")}</button>
        </div>
      </div>
      {err && <div className="error">{err}</div>}
      {pinOpen && <ChangePin onClose={() => setPinOpen(false)} />}
      {delOpen && <DeleteAccount onClose={() => setDelOpen(false)} />}
    </section>
  );
}

function DeleteChild({ cid, name, onDeleted }: { cid: string; name: string; onDeleted: () => void }) {
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState("");
  return (
    <>
      <div className="setting-row">
        <div>
          <div style={{ fontWeight: 600 }}>{t("prof.delete")}</div>
          <div className="desc">{t("prof.deleteDesc")}</div>
        </div>
        <button className="btn danger" onClick={() => setOpen(true)}>{t("prof.delete")}</button>
      </div>
      {open && (
        <Modal onClose={() => setOpen(false)} label={t("prof.delete")}>
          <h2>{t("prof.deleteQ", { name })}</h2>
          <p className="small soft">{t("prof.deleteText")}</p>
          {err && <div className="error">{err}</div>}
          <div className="row end">
            <button className="btn ghost" onClick={() => setOpen(false)}>{t("common.cancel")}</button>
            <button className="btn danger-solid" onClick={async () => {
              try {
                await api.deleteChild(cid);
                onDeleted();
              } catch (e) {
                setErr((e as Error).message);
              }
            }}>{t("prof.deleteOk")}</button>
          </div>
        </Modal>
      )}
    </>
  );
}

function SubjectPicker({ all, value, onChange }: { all: Subject[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="pills">
      {all.map((s) => {
        const on = value.length === 0 || value.includes(s.id);
        return (
          <button key={s.id} type="button" aria-pressed={on} onClick={() => {
            const cur = value.length === 0 ? all.map((x) => x.id) : value;
            const next = on ? cur.filter((x) => x !== s.id) : [...cur, s.id];
            onChange(next.length === all.length ? [] : next.length ? next : cur);
          }}>
            {s.name}
          </button>
        );
      })}
    </div>
  );
}

function ChildForm({ child, onClose, onSaved }: {
  child?: ChildBrief & { settings?: ChildSettings };
  onClose: () => void;
  onSaved: (c: { id: string }) => void;
}) {
  const { meta } = useMeta();
  const deviceLang = useLang();
  const subjects = useLoad(() => api.subjects(), []);
  const [nickname, setNickname] = useState(child?.nickname ?? "");
  const [avatar, setAvatar] = useState(child?.avatar ?? 0);
  const [grade, setGrade] = useState(child?.grade ?? 3);
  const [subs, setSubs] = useState<string[]>(child?.settings?.subjects ?? []);
  const [lang, setLangValue] = useState<string>(child?.settings?.lang ?? child?.lang ?? deviceLang);
  const [state, setState] = useState(child?.settings?.state ?? "");
  const [school, setSchool] = useState(child?.settings?.school ?? "");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const langs = (meta?.langs.map((l) => l.id) ?? LANGS) as Lang[];

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!nickname.trim()) return setErr(t("cf.nickRequired"));
    setBusy(true);
    setErr("");
    const body = { nickname: nickname.trim(), avatar, grade, subjects: subs, lang, state, school };
    try {
      const c = child ? await api.patchChild(child.id, body) : await api.addChild(body);
      rememberChildLang(c.id, lang);
      onSaved(c);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal onClose={onClose} label={child ? t("cf.edit") : t("cf.add")}>
      <form onSubmit={save} className="stack loose">
        <h2>{child ? t("cf.edit") : t("cf.add")}</h2>
        <div className="field">
          <label htmlFor="nick">{t("cf.nick")}</label>
          <input id="nick" className="input" maxLength={12} value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder={t("cf.nickPh")} />
        </div>
        <div className="field">
          <span className="label">{t("cf.color")}</span>
          <div className="row" style={{ gap: 8 }}>
            {AVATAR_COLORS.map((_, i) => (
              <button key={i} type="button" onClick={() => setAvatar(i)} aria-pressed={i === avatar} aria-label={t("cf.colorN", { n: i + 1 })}
                style={{ border: "none", background: "none", padding: 0, cursor: "pointer", borderRadius: "50%",
                  outline: i === avatar ? "2px solid var(--accent)" : "none", outlineOffset: 2 }}>
                <Avatar i={i} name={nickname || "A"} size="sm" />
              </button>
            ))}
          </div>
        </div>
        <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))" }}>
          <div className="field">
            <label htmlFor="grade">{t("cf.grade")}</label>
            <select id="grade" className="input" value={grade} onChange={(e) => setGrade(Number(e.target.value))}>
              {(meta?.grades ?? []).map((g) => (
                <option key={g.grade} value={g.grade}>{g.label}</option>
              ))}
            </select>
          </div>
          {langs.length > 1 && (
            <div className="field">
              <label htmlFor="clang">{t("cf.lang")}</label>
              <select id="clang" className="input" value={lang} onChange={(e) => setLangValue(e.target.value)}>
                {langs.map((l) => (
                  <option key={l} value={l} lang={l}>{LANG_NAMES[l]}</option>
                ))}
              </select>
            </div>
          )}
          {meta && meta.states.length > 0 && (
            <div className="field">
              <label htmlFor="cstate">{t("cf.state")}</label>
              <select id="cstate" className="input" value={state} onChange={(e) => setState(e.target.value)}>
                <option value="">{t("common.notSet")}</option>
                {meta.states.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          )}
          {meta && meta.schoolTypes.length > 0 && (
            <div className="field">
              <label htmlFor="cschool">{t("cf.school")}</label>
              <select id="cschool" className="input" value={school} onChange={(e) => setSchool(e.target.value)}>
                <option value="">{t("common.notSet")}</option>
                {meta.schoolTypes.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          )}
        </div>
        {meta && meta.states.length > 0 && <p className="xsmall muted">{t("cf.profileNote")}</p>}
        {subjects.data && subjects.data.length > 1 && (
          <div className="field">
            <span className="label">{t("cf.subjects")}</span>
            <SubjectPicker all={subjects.data} value={subs} onChange={setSubs} />
          </div>
        )}
        {err && <div className="error">{err}</div>}
        <div className="row end">
          <button type="button" className="btn ghost" onClick={onClose}>{t("common.cancel")}</button>
          <button className="btn primary" disabled={busy}>{t("common.save")}</button>
        </div>
      </form>
    </Modal>
  );
}

function ChangePin({ onClose }: { onClose: () => void }) {
  const [pin, setPin] = useState("");
  const [err, setErr] = useState("");
  const [ok, setOk] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(pin)) return setErr(t("err.pin"));
    try {
      const r = await api.setPin(pin);
      session.setParent(r.token);
      setOk(true);
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  return (
    <Modal onClose={onClose} label={t("cp.title")}>
      <form onSubmit={save} className="stack loose">
        <h2>{t("cp.title")}</h2>
        {ok ? (
          <div className="notice good">{t("cp.saved")}</div>
        ) : (
          <div className="field">
            <label htmlFor="np">{t("cp.new")}</label>
            <input id="np" className="input" type="password" inputMode="numeric" maxLength={6} value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
          </div>
        )}
        {err && <div className="error">{err}</div>}
        <div className="row end">
          <button type="button" className="btn ghost" onClick={onClose}>{ok ? t("common.close") : t("common.cancel")}</button>
          {!ok && <button className="btn primary">{t("common.save")}</button>}
        </div>
      </form>
    </Modal>
  );
}

function DeleteAccount({ onClose }: { onClose: () => void }) {
  const nav = useNavigate();
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  async function del(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.deleteFamily(pw);
      session.logout();
      nav("/welcome");
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  return (
    <Modal onClose={onClose} label={t("acc.del")}>
      <form onSubmit={del} className="stack loose">
        <h2>{t("acc.del")}</h2>
        <p className="small soft">{t("acc.delText")}</p>
        <div className="field">
          <label htmlFor="dpw">{t("acc.delPw")}</label>
          <input id="dpw" className="input" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        </div>
        {err && <div className="error">{err}</div>}
        <div className="row end">
          <button type="button" className="btn ghost" onClick={onClose}>{t("common.cancel")}</button>
          <button className="btn danger-solid" disabled={!pw}>{t("acc.delOk")}</button>
        </div>
      </form>
    </Modal>
  );
}
