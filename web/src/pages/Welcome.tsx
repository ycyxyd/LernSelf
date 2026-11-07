import { BookOpen, ChevronLeft, RefreshCw, Search, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Footer } from "../components/ui";
import { api, apiBase, session } from "../lib/api";
import { useMeta } from "../lib/meta";
import { isNative } from "../lib/native";

const FEATURES = [
  { icon: Search, title: "摸底测评", text: "十几道题定位薄弱点，沿先修关系追到低年级的根源。" },
  { icon: RefreshCw, title: "按记忆曲线复习", text: "学过的知识点和单词按间隔自动安排复习。" },
  { icon: BookOpen, title: "每日单词", text: "小学、中考、高考词表，学习卡、选义和拼写练习。" },
  { icon: ShieldCheck, title: "家长掌控", text: "学习时长、AI 助教和全部对话记录都由家长管理。" },
];

export function Welcome() {
  const { meta, error } = useMeta();
  if (session.family) return <Navigate to="/" replace />;
  return (
    <>
      <main className="page narrow">
        <div className="row nowrap" style={{ gap: 10 }}>
          <span className="brand-mark">L</span>
          <b style={{ fontSize: "1.0625rem" }}>LernSelf</b>
        </div>
        <section className="hero-panel">
          <h1>按自己的节奏，系统地自学</h1>
          <p>小学到高中的数学、语文、英语、物理知识图谱，配合摸底测评、练习、每日单词和 AI 助教。</p>
        </section>
        <div className="stack">
          <Link className="btn primary lg block" to="/register">
            创建家长账号
          </Link>
          <Link className="btn lg block" to="/login">
            登录
          </Link>
        </div>
        <section className="card stack loose">
          {FEATURES.map((f) => (
            <div key={f.title} className="feature">
              <span className="icon-box accent">
                <f.icon size={20} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <div className="stack tight" style={{ gap: 2 }}>
                <span className="title">{f.title}</span>
                <span className="text">{f.text}</span>
              </div>
            </div>
          ))}
        </section>
        {isNative && !apiBase() && (
          <div className="notice info">
            首次使用 App，请先<Link to="/server">填写学习服务器地址</Link>。
          </div>
        )}
        {error ? (
          <div className="notice bad">
            无法连接学习服务器（{apiBase() || "本站"}）。<Link to="/server">设置服务器地址</Link>
          </div>
        ) : null}
        <p className="xsmall muted center">
          {meta && !meta.commercialMode && "非商用版本 · "}
          <Link to="/server">服务器设置</Link>
        </p>
      </main>
      <Footer />
    </>
  );
}

function AuthFrame({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <main className="auth-wrap">
      <div className="auth-card">
        <Link to="/welcome" className="btn ghost" style={{ alignSelf: "flex-start" }}>
          <ChevronLeft size={18} /> 返回
        </Link>
        <div className="page-head">
          <h1>{title}</h1>
          {sub && <p className="soft small">{sub}</p>}
        </div>
        {children}
      </div>
    </main>
  );
}

export function Login() {
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const r = await api.login(email, password);
      session.family = r.token;
      nav(r.hasPin ? "/" : "/setup-pin", { replace: true });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthFrame title="家长登录">
      <form onSubmit={submit} className="card stack loose">
        <div className="field">
          <label htmlFor="email">邮箱</label>
          <input id="email" className="input" type="email" autoComplete="email" required value={email}
            onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="pw">密码</label>
          <input id="pw" className="input" type="password" autoComplete="current-password" required value={password}
            onChange={(e) => setPassword(e.target.value)} />
        </div>
        {err && <div className="error">{err}</div>}
        <button className="btn primary lg block" disabled={busy}>
          {busy ? "登录中" : "登录"}
        </button>
      </form>
      <p className="center small soft">
        还没有账号？<Link to="/register">创建家长账号</Link>
      </p>
    </AuthFrame>
  );
}

export function Register() {
  const nav = useNavigate();
  const { meta } = useMeta();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [consent, setConsent] = useState(false);
  const [adult, setAdult] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) return setErr("密码至少 8 位");
    if (!consent || !adult) return setErr("请先确认下面两项");
    setBusy(true);
    setErr("");
    try {
      const r = await api.register(email, password, consent);
      session.family = r.token;
      nav("/setup-pin", { replace: true });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthFrame title="创建家长账号" sub="账号由家长创建和管理。孩子不需要邮箱，只用一个昵称。">
      <form onSubmit={submit} className="card stack loose">
        <div className="field">
          <label htmlFor="email">家长邮箱</label>
          <input id="email" className="input" type="email" autoComplete="email" required value={email}
            onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="pw">密码（至少 8 位）</label>
          <input id="pw" className="input" type="password" autoComplete="new-password" required minLength={8}
            value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <label className="check">
          <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} />
          <span>我是孩子的家长或监护人，已年满 18 岁。</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>
            我已阅读<Link to="/privacy" target="_blank">隐私说明</Link>，同意为孩子的学习保存作答记录和学习进度。
            {meta && meta.tutorBackend !== "offline" && "打开 AI 助教后，孩子的提问会发给 AI 服务处理。"}
          </span>
        </label>
        {err && <div className="error">{err}</div>}
        <button className="btn primary lg block" disabled={busy}>
          {busy ? "提交中" : "创建账号"}
        </button>
      </form>
    </AuthFrame>
  );
}
