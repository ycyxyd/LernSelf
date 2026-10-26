import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { PinPad } from "../components/PinPad";
import { AVATARS, Avatar, ErrorBox, Footer, Loading, Modal, Stars, SUBJECT_ICON, TopBar, useLoad } from "../components/ui";
import { api, onSessionChange, session } from "../lib/api";
import { gradeLabel, useMeta } from "../lib/meta";
import type { Child, Report, Subject } from "../lib/types";

function ParentGate({ children }: { children: ReactNode }) {
  const nav = useNavigate();
  const [, setTick] = useState(0);
  useEffect(() => onSessionChange(() => setTick((t) => t + 1)), []);
  if (!session.parent)
    return (
      <>
        <TopBar title="家长中心" back="/" />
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
      <ParentHome />
    </ParentGate>
  );
}

function ParentHome() {
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const { meta } = useMeta();
  const fam = useLoad(() => api.family(), []);
  const [adding, setAdding] = useState(sp.get("add") === "1");
  const [pinOpen, setPinOpen] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [msg, setMsg] = useState("");

  async function toggleAi(v: boolean) {
    try {
      await api.familySettings({ aiTutor: v });
      fam.setData(fam.data ? { ...fam.data, settings: { ...fam.data.settings, aiTutor: v } } : fam.data);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function exportAll() {
    try {
      download("lernself-family.json", await api.exportFamily());
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  return (
    <>
      <TopBar
        title="🔒 家长中心"
        back="/"
        right={
          <button
            className="btn ghost"
            onClick={() => {
              session.setParent(null);
              nav("/");
            }}
          >
            锁定
          </button>
        }
      />
      <main className="page">
        {fam.loading && !fam.data && <Loading />}
        {!!fam.error && <ErrorBox error={fam.error} onRetry={fam.reload} />}
        {msg && <div className="notice bad">{msg}</div>}
        {fam.data && (
          <>
            <section>
              <div className="row between">
                <h2 style={{ margin: 0 }}>孩子</h2>
                {fam.data.children.length < 6 && (
                  <button className="btn primary" onClick={() => setAdding(true)}>
                    + 添加孩子
                  </button>
                )}
              </div>
              <div className="grid" style={{ marginTop: 12 }}>
                {fam.data.children.map((c) => (
                  <Link key={c.id} className="card tap" to={`/parent/child/${c.id}`}>
                    <div className="row" style={{ flexWrap: "nowrap" }}>
                      <Avatar i={c.avatar} />
                      <div>
                        <h3 style={{ margin: 0 }}>{c.nickname}</h3>
                        <div className="muted tiny">{gradeLabel(meta, c.grade)} · 看学习报告和设置 →</div>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
              {fam.data.children.length === 0 && !adding && (
                <div className="card soft" style={{ marginTop: 12 }}>
                  还没有孩子的档案。点「添加孩子」创建一个，只需要昵称和年级。
                </div>
              )}
            </section>

            <section className="section">
              <h2>设置</h2>
              <div className="stack">
                <div className="card">
                  <label className="check" style={{ alignItems: "center" }}>
                    <input
                      type="checkbox"
                      checked={fam.data.settings.aiTutor}
                      onChange={(e) => toggleAi(e.target.checked)}
                    />
                    <span>
                      <b>AI 辅导（小灯）</b>
                      <div className="muted tiny">
                        {meta?.tutorBackend === "offline"
                          ? "服务器没有接 AI 模型，小灯只会讲课本里的要点和解析。"
                          : `打开后孩子的提问会发给 AI 服务（${meta?.tutorBackend}）。关掉以后小灯只讲课本要点，不联网问 AI。`}
                        所有对话都会记录在每个孩子的报告里，保留 {meta?.tutorLogDays ?? 90} 天。
                      </div>
                    </span>
                  </label>
                </div>
                <div className="card row between">
                  <div>
                    <b>家长 PIN</b>
                    <div className="muted tiny">进入家长中心要用。</div>
                  </div>
                  <button className="btn" onClick={() => setPinOpen(true)}>
                    修改 PIN
                  </button>
                </div>
                <div className="card row between">
                  <div>
                    <b>我的数据</b>
                    <div className="muted tiny">导出全家所有学习数据（JSON 文件）。账号：{fam.data.email}</div>
                  </div>
                  <button className="btn" onClick={exportAll}>
                    导出数据
                  </button>
                </div>
                <div className="card row between">
                  <div>
                    <b>这台设备</b>
                    <div className="muted tiny">退出后这台设备上需要重新登录。</div>
                  </div>
                  <div className="row">
                    <Link className="btn ghost" to="/server">
                      服务器设置
                    </Link>
                    <button
                      className="btn"
                      onClick={() => {
                        session.logout();
                        nav("/welcome");
                      }}
                    >
                      退出登录
                    </button>
                  </div>
                </div>
                <div className="card row between">
                  <div>
                    <b>删除账号</b>
                    <div className="muted tiny">永久删除家长账号和所有孩子的学习数据，不能恢复。</div>
                  </div>
                  <button className="btn danger" onClick={() => setDelOpen(true)}>
                    删除账号
                  </button>
                </div>
              </div>
            </section>
          </>
        )}
      </main>
      <Footer />
      {adding && (
        <ChildForm
          onClose={() => {
            setAdding(false);
            if (sp.get("add")) setSp({});
          }}
          onSaved={() => {
            setAdding(false);
            if (sp.get("add")) setSp({});
            fam.reload();
          }}
        />
      )}
      {pinOpen && <ChangePin onClose={() => setPinOpen(false)} />}
      {delOpen && <DeleteAccount onClose={() => setDelOpen(false)} />}
    </>
  );
}

function SubjectPicker({ all, value, onChange }: { all: Subject[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="seg">
      {all.map((s) => {
        const on = value.length === 0 || value.includes(s.id);
        return (
          <button
            key={s.id}
            type="button"
            aria-pressed={on}
            onClick={() => {
              const cur = value.length === 0 ? all.map((x) => x.id) : value;
              const next = on ? cur.filter((x) => x !== s.id) : [...cur, s.id];
              onChange(next.length === all.length ? [] : next.length ? next : cur);
            }}
          >
            {SUBJECT_ICON[s.id]} {s.name}
          </button>
        );
      })}
    </div>
  );
}

function ChildForm({ child, onClose, onSaved }: { child?: Child | Report["child"] & { settings?: Child["settings"] }; onClose: () => void; onSaved: () => void }) {
  const { meta } = useMeta();
  const subjects = useLoad(() => api.subjects(), []);
  const [nickname, setNickname] = useState(child?.nickname ?? "");
  const [avatar, setAvatar] = useState(child?.avatar ?? Math.floor(Math.random() * AVATARS.length));
  const [grade, setGrade] = useState(child?.grade ?? 1);
  const [subs, setSubs] = useState<string[]>(child?.settings?.subjects ?? []);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const gradeOptions = meta?.grades ?? [];

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!nickname.trim()) return setErr("请填一个昵称");
    setBusy(true);
    setErr("");
    try {
      if (child) await api.patchChild(child.id, { nickname: nickname.trim(), avatar, grade, subjects: subs });
      else await api.addChild({ nickname: nickname.trim(), avatar, grade, subjects: subs });
      onSaved();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal onClose={onClose}>
      <form onSubmit={save}>
        <h2>{child ? "修改档案" : "添加孩子"}</h2>
        <div className="field">
          <label htmlFor="nick">昵称（不用真实姓名）</label>
          <input id="nick" className="input" maxLength={12} value={nickname} onChange={(e) => setNickname(e.target.value)}
            placeholder="比如：小雨" />
        </div>
        <div className="label">头像</div>
        <div className="row" style={{ gap: 8, margin: "6px 0 14px" }}>
          {AVATARS.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setAvatar(i)}
              aria-pressed={i === avatar}
              aria-label={`头像 ${i + 1}`}
              style={{
                border: "none",
                background: "none",
                padding: 0,
                cursor: "pointer",
                borderRadius: "50%",
                outline: i === avatar ? "3px solid var(--primary)" : "none",
                outlineOffset: 2,
              }}
            >
              <Avatar i={i} size="sm" />
            </button>
          ))}
        </div>
        <div className="field">
          <label htmlFor="grade">年级</label>
          <select id="grade" className="input" value={grade} onChange={(e) => setGrade(Number(e.target.value))}>
            {gradeOptions.map((g) => (
              <option key={g.grade} value={g.grade}>
                {g.label}
              </option>
            ))}
          </select>
        </div>
        {subjects.data && (
          <>
            <div className="label">学习科目</div>
            <div style={{ margin: "6px 0 14px" }}>
              <SubjectPicker all={subjects.data} value={subs} onChange={setSubs} />
            </div>
          </>
        )}
        {err && <div className="error">{err}</div>}
        <div className="row">
          <button className="btn primary" disabled={busy}>
            保存
          </button>
          <button type="button" className="btn ghost" onClick={onClose}>
            取消
          </button>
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
    <Modal onClose={onClose}>
      <form onSubmit={save}>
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
        <div className="row" style={{ marginTop: 10 }}>
          {!ok && <button className="btn primary">保存</button>}
          <button type="button" className="btn ghost" onClick={onClose}>
            {ok ? "关闭" : "取消"}
          </button>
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
    <Modal onClose={onClose}>
      <form onSubmit={del}>
        <h2>删除账号</h2>
        <p>家长账号、所有孩子的档案、作答记录、诊断和 AI 对话记录都会被永久删除。</p>
        <div className="field">
          <label htmlFor="dpw">输入登录密码确认</label>
          <input id="dpw" className="input" type="password" autoComplete="current-password" value={pw}
            onChange={(e) => setPw(e.target.value)} />
        </div>
        {err && <div className="error">{err}</div>}
        <div className="row">
          <button className="btn danger" disabled={!pw}>
            永久删除
          </button>
          <button type="button" className="btn ghost" onClick={onClose}>
            取消
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- 单个孩子的报告

export function ParentChild() {
  return (
    <ParentGate>
      <ChildReport />
    </ParentGate>
  );
}

function ChildReport() {
  const { cid = "" } = useParams();
  const nav = useNavigate();
  const rep = useLoad(() => api.report(cid), [cid]);
  const [edit, setEdit] = useState(false);
  const [msg, setMsg] = useState("");
  const [confirmDel, setConfirmDel] = useState(false);

  if (rep.loading && !rep.data) return <Loading />;
  if (rep.error && !rep.data)
    return (
      <main className="page">
        <ErrorBox error={rep.error} onRetry={rep.reload} />
      </main>
    );
  const r = rep.data;
  if (!r) return null;

  async function setLimit(key: "dailyGoal" | "dailyMinutes", v: number) {
    try {
      await api.patchChild(cid, { [key]: v });
      rep.setData(r ? { ...r, settings: { ...r.settings, [key]: v } } : r);
      setMsg("已保存");
      setTimeout(() => setMsg(""), 1500);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function removeChild() {
    try {
      await api.deleteChild(cid);
      nav("/parent");
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  const maxDay = Math.max(1, ...r.week.map((d) => d.total));
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const key = d.toISOString().slice(0, 10);
    const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const hit = r.week.find((w) => w.day === local || w.day === key);
    return { label: "日一二三四五六"[d.getDay()], total: hit?.total ?? 0, correct: hit?.correct ?? 0 };
  });
  const acc = r.weekTotal ? Math.round((r.weekCorrect / r.weekTotal) * 100) : 0;

  return (
    <>
      <TopBar
        title={`${r.child.nickname} 的学习报告`}
        back="/parent"
        right={
          <button className="btn ghost" onClick={() => setEdit(true)}>
            修改档案
          </button>
        }
      />
      <main className="page">
        <div className="row" style={{ flexWrap: "nowrap" }}>
          <Avatar i={r.child.avatar} size="lg" />
          <div>
            <h1 style={{ margin: 0 }}>{r.child.nickname}</h1>
            <div className="muted">
              {r.gradeLabel} · 连续学习 {r.streak} 天 · 今天 {r.minutesToday} 分钟
            </div>
          </div>
        </div>

        <div className="grid" style={{ marginTop: 16 }}>
          <div className="card">
            <h3>最近 7 天</h3>
            <div className="row" style={{ gap: 18 }}>
              <div className="stat">
                <b>{r.weekTotal}</b>
                <span>做题</span>
              </div>
              <div className="stat">
                <b>{acc}%</b>
                <span>正确率</span>
              </div>
            </div>
            <div className="week" aria-label="每天做题数">
              {days.map((d, i) => (
                <div className="col" key={i}>
                  <span>{d.total || ""}</span>
                  <div className="b" style={{ height: `${(d.total / maxDay) * 80}%` }} title={`${d.total} 题，对 ${d.correct}`}>
                    <div className="c" style={{ height: d.total ? `${(d.correct / d.total) * 100}%` : 0 }} />
                  </div>
                  <span>{d.label}</span>
                </div>
              ))}
            </div>
            <div className="legend" style={{ marginTop: 6 }}>
              <span>
                <i style={{ background: "var(--sky)" }} />
                做题
              </span>
              <span>
                <i style={{ background: "var(--good)" }} />
                答对
              </span>
            </div>
          </div>

          <div className="card">
            <h3>各科进度</h3>
            <table className="table">
              <thead>
                <tr>
                  <th>科目</th>
                  <th>练过</th>
                  <th>掌握</th>
                  <th>要补</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(r.subjects).map(([id, s]) => (
                  <tr key={id}>
                    <td>
                      {SUBJECT_ICON[id]} {s.name}
                    </td>
                    <td>{s.practiced}</td>
                    <td>{s.mastered}</td>
                    <td>{s.weak}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="card">
            <h3>学习规则</h3>
            <div className="field">
              <label htmlFor="goal">每天目标题数</label>
              <select id="goal" className="input" value={r.settings.dailyGoal ?? 10}
                onChange={(e) => setLimit("dailyGoal", Number(e.target.value))}>
                {[5, 10, 15, 20, 30].map((n) => (
                  <option key={n} value={n}>
                    {n} 道
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="mins">每天最多学习</label>
              <select id="mins" className="input" value={r.settings.dailyMinutes ?? 30}
                onChange={(e) => setLimit("dailyMinutes", Number(e.target.value))}>
                {[0, 15, 20, 30, 45, 60, 90].map((n) => (
                  <option key={n} value={n}>
                    {n === 0 ? "不限" : `${n} 分钟`}
                  </option>
                ))}
              </select>
            </div>
            {msg && <div className="muted tiny">{msg}</div>}
          </div>
        </div>

        <section className="section">
          <h2>需要加强的知识点</h2>
          {r.weak.length === 0 ? (
            <div className="card soft">目前没有明显的薄弱点。</div>
          ) : (
            <div className="card">
              <table className="table">
                <thead>
                  <tr>
                    <th>知识点</th>
                    <th>年级</th>
                    <th>掌握度</th>
                    <th>做过</th>
                  </tr>
                </thead>
                <tbody>
                  {r.weak.map((w) => (
                    <tr key={w.id}>
                      <td>{w.name}</td>
                      <td>{w.gradeLabel}</td>
                      <td>
                        <Stars n={w.p >= 0.55 ? 1 : 0} label={false} /> {Math.round(w.p * 100)}%
                      </td>
                      <td>{w.attempts} 题</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {r.diagnoses.length > 0 && (
          <section className="section">
            <h2>摸底记录</h2>
            <div className="card">
              <table className="table">
                <thead>
                  <tr>
                    <th>日期</th>
                    <th>范围</th>
                    <th>结果</th>
                    <th>卡住的根源</th>
                  </tr>
                </thead>
                <tbody>
                  {r.diagnoses.map((d) => (
                    <tr key={d.id}>
                      <td>{new Date(d.createdAt * 1000).toLocaleDateString("zh-CN")}</td>
                      <td>
                        {SUBJECT_ICON[d.subject]} {d.title}
                      </td>
                      <td>{d.done ? `掌握 ${d.counts.mastered} · 要补 ${d.counts.weak}` : "没做完"}</td>
                      <td>{d.roots.map((x) => x.name).join("、") || "无"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <section className="section">
          <h2>和小灯的对话</h2>
          <p className="muted tiny">
            今天问了 {r.tutor.today} 次（每天上限 {r.tutor.limit}）。被安全规则拦下的对话会标黄。
          </p>
          {r.tutor.flagged.length > 0 && (
            <div className="notice" style={{ marginBottom: 12 }}>
              有 {r.tutor.flagged.length} 条对话触发了安全提醒，请留意下面标黄的内容，必要时和孩子聊一聊。
            </div>
          )}
          <div className="card">
            {r.tutor.recent.length === 0 ? (
              <div className="muted">还没有对话。</div>
            ) : (
              <div className="log">
                {r.tutor.recent.map((t, i) => (
                  <div key={i} className={`item ${t.flagged ? "flag" : ""}`}>
                    <span className="muted tiny">
                      {new Date(t.created_at * 1000).toLocaleString("zh-CN")} · {t.role === "child" ? r.child.nickname : "小灯"}
                    </span>
                    <div>{t.content}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="section">
          <div className="card row between">
            <div>
              <b>删除这个孩子的档案</b>
              <div className="muted tiny">作答记录、诊断和对话一起删除，不能恢复。</div>
            </div>
            <button className="btn danger" onClick={() => setConfirmDel(true)}>
              删除档案
            </button>
          </div>
        </section>
      </main>
      {edit && (
        <ChildForm
          child={{ ...r.child, settings: r.settings }}
          onClose={() => setEdit(false)}
          onSaved={() => {
            setEdit(false);
            rep.reload();
          }}
        />
      )}
      {confirmDel && (
        <Modal onClose={() => setConfirmDel(false)}>
          <h2>删除 {r.child.nickname} 的档案？</h2>
          <p>所有学习记录都会被永久删除。</p>
          <div className="row">
            <button className="btn danger" onClick={removeChild}>
              确认删除
            </button>
            <button className="btn ghost" onClick={() => setConfirmDel(false)}>
              取消
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
