import { TriangleAlert } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { PinPad } from "../components/PinPad";
import { AVATAR_COLORS, Avatar, ErrorBox, Footer, Loading, Modal, useLoad } from "../components/ui";
import { api, onSessionChange, session } from "../lib/api";
import { gradeLabel, useMeta } from "../lib/meta";
import type { ChildBrief, ChildSettings, Family, Report, Subject } from "../lib/types";

function ParentGate({ children }: { children: ReactNode }) {
  const nav = useNavigate();
  const [, setTick] = useState(0);
  useEffect(() => onSessionChange(() => setTick((t) => t + 1)), []);
  if (!session.parent)
    return (
      <>
        <main className="page narrow" />
        <PinPad onClose={() => nav("/")} onOk={() => setTick((t) => t + 1)} />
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

/** /parent：有孩子就进第一个孩子的报告，没有就先添加。 */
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
            <h1>添加第一个孩子</h1>
            <p className="soft small">只需要昵称和年级。孩子不需要邮箱，也不需要真实姓名。</p>
          </div>
          <button className="btn primary lg" onClick={() => setAdding(true)}>
            添加孩子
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

function ParentHeader({ family, cid, onAdd }: { family: Family; cid?: string; onAdd?: () => void }) {
  const nav = useNavigate();
  const { meta } = useMeta();
  return (
    <header className="topbar wide" style={{ background: "var(--surface)", borderBottom: "1px solid var(--line)" }}>
      <div className="topbar-inner" style={{ flexWrap: "wrap", gap: 12 }}>
        <Link to="/" className="row nowrap" style={{ gap: 10, color: "var(--text)" }} aria-label="返回学习">
          <span className="brand-mark">L</span>
          <b>LernSelf</b>
          <span className="small muted">家长中心</span>
        </Link>
        <div className="grow" />
        {family.children.length > 0 && cid && (
          <>
            <label htmlFor="child-sel" className="small soft">
              孩子
            </label>
            <select id="child-sel" className="input" style={{ width: "auto", minHeight: 40 }} value={cid}
              onChange={(e) => nav(`/parent/child/${e.target.value}`)}>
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
            添加孩子
          </button>
        )}
        <button className="btn" style={{ minHeight: 40 }} onClick={() => {
          session.setParent(null);
          nav("/");
        }}>
          锁定
        </button>
      </div>
    </header>
  );
}

const NAV = [
  ["overview", "概览"],
  ["vocab", "单词"],
  ["weak", "薄弱知识点"],
  ["diag", "摸底记录"],
  ["ai", "AI 对话记录"],
  ["rules", "学习规则"],
  ["profile", "孩子档案"],
  ["account", "账号与设置"],
] as const;

function ParentDashboard() {
  const { cid = "" } = useParams();
  const nav = useNavigate();
  const fam = useLoad(() => api.family(), []);
  const rep = useLoad(() => api.report(cid), [cid]);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [active, setActive] = useState("overview");

  if ((rep.loading && !rep.data) || (fam.loading && !fam.data)) return <Loading />;
  if (rep.error && !rep.data) return <main className="page"><ErrorBox error={rep.error} onRetry={rep.reload} /></main>;
  const r = rep.data!;
  const f = fam.data!;

  return (
    <>
      <ParentHeader family={f} cid={cid} onAdd={() => setAdding(true)} />
      <main className="page wide">
        <div className="parent-layout">
          <nav className="parent-nav" aria-label="家长中心导航">
            {NAV.map(([id, label]) => (
              <a key={id} href={`#${id}`} className={active === id ? "active" : ""} onClick={() => setActive(id)}>
                {label}
              </a>
            ))}
          </nav>
          <div className="parent-content">
            <Overview r={r} />
            <VocabSection r={r} />
            <WeakSection r={r} />
            <DiagSection r={r} />
            <AiSection r={r} family={f} onFamily={fam.reload} />
            <RulesSection r={r} cid={cid} onSaved={(s) => rep.setData({ ...r, settings: { ...r.settings, ...s } })} />
            <section id="profile" className="card stack">
              <h2>孩子档案</h2>
              <div className="row between">
                <div className="row nowrap">
                  <Avatar i={r.child.avatar} name={r.child.nickname} />
                  <div>
                    <div style={{ fontWeight: 600 }}>{r.child.nickname}</div>
                    <div className="small muted">{r.gradeLabel}</div>
                  </div>
                </div>
                <button className="btn" onClick={() => setEditing(true)}>
                  修改档案
                </button>
              </div>
              <DeleteChild cid={cid} name={r.child.nickname} onDeleted={() => nav("/parent")} />
            </section>
            <AccountSection family={f} />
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
    return { label: "日一二三四五六"[d.getDay()], total: hit?.total ?? 0, correct: hit?.correct ?? 0 };
  });
  const max = Math.max(1, ...days.map((d) => d.total));
  return (
    <>
      <div id="overview" className="page-head">
        <h1>{r.child.nickname}的学习概览</h1>
        <span className="small muted">最近 7 天</span>
      </div>
      <div className="grid kpis">
        <div className="card kpi">
          <span className="label">今天学习</span>
          <span className="value">{r.minutesToday} 分钟</span>
          <span className="note">{limit ? `每天上限 ${limit} 分钟` : "没有时长上限"}</span>
        </div>
        <div className="card kpi">
          <span className="label">本周做题</span>
          <span className="value">{r.weekTotal} 题</span>
          <span className="note">{acc === null ? "暂无记录" : `正确率 ${acc}%`}</span>
        </div>
        <div className="card kpi">
          <span className="label">本周单词</span>
          <span className="value">{r.vocab?.weekNew ?? 0} 个新词</span>
          <span className="note">复习 {r.vocab ? r.vocab.weekReviews - r.vocab.weekNew : 0} 次</span>
        </div>
        <div className="card kpi">
          <span className="label">连续学习</span>
          <span className="value">{r.streak} 天</span>
          <span className="note">做题或背单词都算</span>
        </div>
      </div>
      <section className="card stack loose" aria-label="每天做题">
        <div className="section-title">
          <h2>每天做题</h2>
          <div className="legend">
            <span><i style={{ background: "var(--chart-1)" }} />做题</span>
            <span><i style={{ background: "var(--accent)" }} />答对</span>
          </div>
        </div>
        <div className="chart" role="img" aria-label={`最近 7 天做题：${days.map((d) => `${d.label} ${d.total} 题`).join("，")}`}>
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
        <h2>各科进度</h2>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>科目</th>
                <th className="num">练过</th>
                <th className="num">掌握</th>
                <th className="num">需要补</th>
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
  if (!v) return <section id="vocab" className="card"><h2>单词</h2><p className="small muted">服务器上没有可用的词库。</p></section>;
  const pct = (v.totals.inBook / Math.max(1, v.book.count)) * 100;
  return (
    <section id="vocab" className="card stack loose">
      <div className="section-title">
        <h2>单词</h2>
        <span className="small muted">每天 {v.dailyNew} 个新词</span>
      </div>
      <div className="grid stats3">
        <div className="stat"><b>{v.totals.learned}</b><span>已学</span></div>
        <div className="stat"><b>{v.totals.mastered}</b><span>已掌握</span></div>
        <div className="stat"><b>{v.totals.wrong}</b><span>错词本</span></div>
      </div>
      <div className="stack tight">
        <div className="row between small soft">
          <span>{v.book.name}</span>
          <span>{v.totals.inBook} / {v.book.count}</span>
        </div>
        <div className="bar"><i style={{ width: `${pct}%` }} /></div>
      </div>
      {v.recentWrong.length > 0 && <p className="small soft">最近常错：{v.recentWrong.slice(0, 6).join("、")}</p>}
    </section>
  );
}

function WeakSection({ r }: { r: Report }) {
  return (
    <section id="weak" className="card stack">
      <h2>需要加强的知识点</h2>
      {r.weak.length === 0 ? (
        <p className="small muted">目前没有明显的薄弱点。</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>知识点</th>
                <th>年级</th>
                <th className="num">掌握度</th>
                <th className="num">做过</th>
              </tr>
            </thead>
            <tbody>
              {r.weak.map((w) => (
                <tr key={w.id}>
                  <td>{w.name}</td>
                  <td className="soft">{w.gradeLabel}</td>
                  <td className="num" style={{ color: w.p < 0.4 ? "var(--bad)" : "var(--warn)" }}>{Math.round(w.p * 100)}%</td>
                  <td className="num">{w.attempts} 题</td>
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
      <h2>摸底记录</h2>
      {r.diagnoses.length === 0 ? (
        <p className="small muted">还没有做过摸底测评。</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>日期</th>
                <th>范围</th>
                <th>结果</th>
                <th>薄弱点的根源</th>
              </tr>
            </thead>
            <tbody>
              {r.diagnoses.map((d) => (
                <tr key={d.id}>
                  <td className="nowrap-text">{new Date(d.createdAt * 1000).toLocaleDateString("zh-CN")}</td>
                  <td>{d.title}</td>
                  <td className="nowrap-text">{d.done ? `掌握 ${d.counts.mastered} · 需要补 ${d.counts.weak}` : "未完成"}</td>
                  <td>{d.roots.map((x) => x.name).join("、") || "无"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

const TUTOR_REQ: Record<string, string> = { "[explain]": "（请求讲解知识点）", "[hint]": "（请求解题提示）" };

function AiSection({ r, family, onFamily }: { r: Report; family: Family; onFamily: () => void }) {
  const { meta } = useMeta();
  const [err, setErr] = useState("");
  async function toggle(v: boolean) {
    try {
      await api.familySettings({ aiTutor: v });
      onFamily();
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  return (
    <section id="ai" className="card stack loose">
      <div className="section-title">
        <h2>AI 对话记录</h2>
        <span className="small muted">
          今天 {r.tutor.today} 次 · 每天上限 {r.tutor.limit} 次 · 保留 {meta?.tutorLogDays ?? 90} 天
        </span>
      </div>
      <label className="check">
        <input type="checkbox" checked={family.settings.aiTutor} onChange={(e) => toggle(e.target.checked)} />
        <span>
          <b>允许使用 AI 助教</b>
          <span className="small muted" style={{ display: "block" }}>
            {meta?.tutorBackend === "offline"
              ? "服务器没有接 AI 模型，AI 助教只讲课本要点和题目解析。"
              : `打开后孩子的提问会发给 AI 服务（${meta?.tutorBackend}）。关闭后只讲课本要点，不联网。`}
            这个设置对全家所有孩子生效。
          </span>
        </span>
      </label>
      {err && <div className="error">{err}</div>}
      {r.tutor.flagged.length > 0 && (
        <div className="notice">
          <TriangleAlert size={18} aria-hidden="true" />
          <div>有 {r.tutor.flagged.length} 条对话触发了安全提醒（例如提到个人信息），请查看下面标黄的内容。</div>
        </div>
      )}
      {r.tutor.recent.length === 0 ? (
        <p className="small muted">还没有对话。</p>
      ) : (
        <div className="log">
          {r.tutor.recent.map((t, i) => (
            <div key={i} className={`item ${t.flagged ? "flag" : ""}`}>
              <span className="who">{t.role === "child" ? r.child.nickname : "AI 助教"}</span>
              <span className="grow">
                {TUTOR_REQ[t.content] ?? t.content}
                <span className="xsmall muted" style={{ display: "block" }}>
                  {new Date(t.created_at * 1000).toLocaleString("zh-CN")}
                </span>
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
      setMsg("已保存");
      setTimeout(() => setMsg(""), 1500);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }
  const v = r.vocab;
  return (
    <section id="rules" className="card stack loose">
      <div className="section-title">
        <h2>学习规则</h2>
        {msg && <span className="small soft" role="status">{msg}</span>}
      </div>
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))" }}>
        <div className="field">
          <label htmlFor="mins">每天最多学习</label>
          <select id="mins" className="input" value={r.settings.dailyMinutes ?? 30} onChange={(e) => set({ dailyMinutes: Number(e.target.value) })}>
            {[0, 15, 20, 30, 45, 60, 90].map((n) => (
              <option key={n} value={n}>{n === 0 ? "不限" : `${n} 分钟`}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="goal">每天目标题数</label>
          <select id="goal" className="input" value={r.settings.dailyGoal ?? 10} onChange={(e) => set({ dailyGoal: Number(e.target.value) })}>
            {[5, 10, 15, 20, 30].map((n) => (
              <option key={n} value={n}>{n} 题</option>
            ))}
          </select>
        </div>
        {v && (
          <>
            <div className="field">
              <label htmlFor="vdaily">每天新词</label>
              <select id="vdaily" className="input" value={v.dailyNew} onChange={(e) => set({ vocabDaily: Number(e.target.value) })}>
                {[0, 5, 10, 15, 20, 30].map((n) => (
                  <option key={n} value={n}>{n === 0 ? "只复习" : `${n} 个`}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="vbook">词库</label>
              <select id="vbook" className="input" value={v.book.id} onChange={(e) => set({ vocabBook: e.target.value })}>
                {v.books.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}（{b.count} 词）</option>
                ))}
              </select>
            </div>
          </>
        )}
      </div>
      <p className="xsmall muted">时长按做题和背单词的间隔估算。到了上限，孩子端会提示休息。</p>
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
      <h2>账号与设置</h2>
      <div>
        <div className="setting-row">
          <div>
            <div style={{ fontWeight: 600 }}>家长 PIN</div>
            <div className="desc">进入家长中心时使用</div>
          </div>
          <button className="btn" onClick={() => setPinOpen(true)}>修改 PIN</button>
        </div>
        <div className="setting-row">
          <div>
            <div style={{ fontWeight: 600 }}>导出数据</div>
            <div className="desc">全家的学习数据（JSON 文件）· 账号 {family.email}</div>
          </div>
          <button className="btn" onClick={exportAll}>导出</button>
        </div>
        <div className="setting-row">
          <div>
            <div style={{ fontWeight: 600 }}>这台设备</div>
            <div className="desc">退出后需要重新登录</div>
          </div>
          <div className="row">
            <Link className="btn ghost" to="/server">服务器设置</Link>
            <button className="btn" onClick={() => {
              session.logout();
              nav("/welcome");
            }}>退出登录</button>
          </div>
        </div>
        <div className="setting-row">
          <div>
            <div style={{ fontWeight: 600 }}>删除账号</div>
            <div className="desc">永久删除家长账号和所有孩子的数据，不能恢复</div>
          </div>
          <button className="btn danger" onClick={() => setDelOpen(true)}>删除账号</button>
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
          <div style={{ fontWeight: 600 }}>删除档案</div>
          <div className="desc">作答记录、单词、测评和对话一起删除</div>
        </div>
        <button className="btn danger" onClick={() => setOpen(true)}>删除档案</button>
      </div>
      {open && (
        <Modal onClose={() => setOpen(false)} label="删除档案">
          <h2>删除{name}的档案？</h2>
          <p className="small soft">所有学习记录都会被永久删除。</p>
          {err && <div className="error">{err}</div>}
          <div className="row end">
            <button className="btn ghost" onClick={() => setOpen(false)}>取消</button>
            <button className="btn danger-solid" onClick={async () => {
              try {
                await api.deleteChild(cid);
                onDeleted();
              } catch (e) {
                setErr((e as Error).message);
              }
            }}>确认删除</button>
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
  const subjects = useLoad(() => api.subjects(), []);
  const [nickname, setNickname] = useState(child?.nickname ?? "");
  const [avatar, setAvatar] = useState(child?.avatar ?? 0);
  const [grade, setGrade] = useState(child?.grade ?? 3);
  const [subs, setSubs] = useState<string[]>(child?.settings?.subjects ?? []);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!nickname.trim()) return setErr("请填写昵称");
    setBusy(true);
    setErr("");
    try {
      const c = child
        ? await api.patchChild(child.id, { nickname: nickname.trim(), avatar, grade, subjects: subs })
        : await api.addChild({ nickname: nickname.trim(), avatar, grade, subjects: subs });
      onSaved(c);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal onClose={onClose} label={child ? "修改档案" : "添加孩子"}>
      <form onSubmit={save} className="stack loose">
        <h2>{child ? "修改档案" : "添加孩子"}</h2>
        <div className="field">
          <label htmlFor="nick">昵称（不要用真实姓名）</label>
          <input id="nick" className="input" maxLength={12} value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="例如：小雨" />
        </div>
        <div className="field">
          <span className="label">头像颜色</span>
          <div className="row" style={{ gap: 8 }}>
            {AVATAR_COLORS.map((_, i) => (
              <button key={i} type="button" onClick={() => setAvatar(i)} aria-pressed={i === avatar} aria-label={`颜色 ${i + 1}`}
                style={{ border: "none", background: "none", padding: 0, cursor: "pointer", borderRadius: "50%",
                  outline: i === avatar ? "2px solid var(--accent)" : "none", outlineOffset: 2 }}>
                <Avatar i={i} name={nickname || "A"} size="sm" />
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <label htmlFor="grade">年级</label>
          <select id="grade" className="input" value={grade} onChange={(e) => setGrade(Number(e.target.value))}>
            {(meta?.grades ?? []).map((g) => (
              <option key={g.grade} value={g.grade}>{g.label}</option>
            ))}
          </select>
        </div>
        {subjects.data && (
          <div className="field">
            <span className="label">学习科目</span>
            <SubjectPicker all={subjects.data} value={subs} onChange={setSubs} />
          </div>
        )}
        {err && <div className="error">{err}</div>}
        <div className="row end">
          <button type="button" className="btn ghost" onClick={onClose}>取消</button>
          <button className="btn primary" disabled={busy}>保存</button>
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
    if (!/^\d{4,6}$/.test(pin)) return setErr("PIN 是 4 到 6 位数字");
    try {
      const r = await api.setPin(pin);
      session.setParent(r.token);
      setOk(true);
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  return (
    <Modal onClose={onClose} label="修改 PIN">
      <form onSubmit={save} className="stack loose">
        <h2>修改 PIN</h2>
        {ok ? (
          <div className="notice good">新的 PIN 已保存。</div>
        ) : (
          <div className="field">
            <label htmlFor="np">新 PIN</label>
            <input id="np" className="input" type="password" inputMode="numeric" maxLength={6} value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
          </div>
        )}
        {err && <div className="error">{err}</div>}
        <div className="row end">
          <button type="button" className="btn ghost" onClick={onClose}>{ok ? "关闭" : "取消"}</button>
          {!ok && <button className="btn primary">保存</button>}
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
    <Modal onClose={onClose} label="删除账号">
      <form onSubmit={del} className="stack loose">
        <h2>删除账号</h2>
        <p className="small soft">家长账号、所有孩子的档案、作答记录、单词、测评和 AI 对话记录都会被永久删除。</p>
        <div className="field">
          <label htmlFor="dpw">输入登录密码确认</label>
          <input id="dpw" className="input" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        </div>
        {err && <div className="error">{err}</div>}
        <div className="row end">
          <button type="button" className="btn ghost" onClick={onClose}>取消</button>
          <button className="btn danger-solid" disabled={!pw}>永久删除</button>
        </div>
      </form>
    </Modal>
  );
}
