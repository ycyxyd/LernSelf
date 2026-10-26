import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Footer, Mascot } from "../components/ui";
import { api, apiBase, session } from "../lib/api";
import { useMeta } from "../lib/meta";
import { isNative } from "../lib/native";

const FEATURES = [
  { icon: "🔍", title: "摸底找漏洞", text: "十几道题就能找到卡住的地方，顺着先修关系一直找回到小学的那个点。" },
  { icon: "🗺️", title: "一步一步闯关", text: "按课本顺序排好的知识地图，每学会一个点就点亮星星。" },
  { icon: "💡", title: "小灯陪你练", text: "做错了先给提示，不直接给答案。AI 小助手只聊学习。" },
  { icon: "🔁", title: "按时复习", text: "学会的内容 1、3、7、16、35 天后自动安排复习，不容易忘。" },
];

export function Welcome() {
  const { meta, error } = useMeta();
  if (session.family) return <Navigate to="/" replace />;
  return (
    <>
      <main className="page narrow" style={{ paddingTop: "calc(28px + env(safe-area-inset-top))" }}>
        <div className="center">
          <Mascot size={110} mood="cheer" />
          <h1 style={{ marginTop: 10 }}>LernSelf 自学乐园</h1>
          <p className="muted">跟着知识图谱自己学：小学到高中的数学、语文、英语、物理。</p>
        </div>
        <div className="stack" style={{ margin: "22px 0" }}>
          <Link className="btn primary lg block" to="/register">
            家长注册
          </Link>
          <Link className="btn lg block" to="/login">
            已有账号，登录
          </Link>
        </div>
        <div className="grid small">
          {FEATURES.map((f) => (
            <div key={f.title} className="card soft">
              <div style={{ fontSize: "1.8rem" }}>{f.icon}</div>
              <h3 style={{ margin: "6px 0 4px" }}>{f.title}</h3>
              <div className="muted tiny">{f.text}</div>
            </div>
          ))}
        </div>
        {isNative && !apiBase() && (
          <div className="notice" style={{ marginTop: 18 }}>
            第一次使用 App，请先 <Link to="/server">填写学习服务器地址</Link>。
          </div>
        )}
        {error ? (
          <div className="notice bad" style={{ marginTop: 18 }}>
            连不上学习服务器（{apiBase() || "本站"}）。<Link to="/server">设置服务器地址</Link>
          </div>
        ) : null}
        {meta && !meta.commercialMode && (
          <p className="muted tiny center" style={{ marginTop: 18 }}>
            非商用版本 · 内容来源和许可见 <Link to="/about">关于与许可</Link>
          </p>
        )}
        <p className="center tiny" style={{ marginTop: 8 }}>
          <Link to="/server">服务器设置</Link>
        </p>
      </main>
      <Footer />
    </>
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
    <main className="page narrow" style={{ paddingTop: "calc(28px + env(safe-area-inset-top))" }}>
      <Link to="/welcome" className="btn ghost">
        ← 返回
      </Link>
      <h1 style={{ marginTop: 12 }}>家长登录</h1>
      <form onSubmit={submit} className="card">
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
          {busy ? "登录中…" : "登录"}
        </button>
      </form>
      <p className="center muted" style={{ marginTop: 16 }}>
        还没有账号？<Link to="/register">注册</Link>
      </p>
    </main>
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
    <main className="page narrow" style={{ paddingTop: "calc(28px + env(safe-area-inset-top))" }}>
      <Link to="/welcome" className="btn ghost">
        ← 返回
      </Link>
      <h1 style={{ marginTop: 12 }}>家长注册</h1>
      <p className="muted">账号由家长创建和管理。孩子不需要邮箱，只用一个昵称。</p>
      <form onSubmit={submit} className="card">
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
        <label className="check" style={{ marginTop: 10 }}>
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>
            我已阅读<Link to="/privacy" target="_blank">隐私说明</Link>，同意为孩子的学习保存作答记录和学习进度。
            {meta && meta.tutorBackend !== "offline" && "如果打开 AI 辅导，孩子的提问会发给 AI 服务处理。"}
          </span>
        </label>
        {err && <div className="error">{err}</div>}
        <button className="btn primary lg block" style={{ marginTop: 16 }} disabled={busy}>
          {busy ? "注册中…" : "注册"}
        </button>
      </form>
    </main>
  );
}
