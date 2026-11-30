import { BookOpen, ChevronLeft, RefreshCw, Route as RouteIcon, Search, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Footer, LangSwitch } from "../components/ui";
import { rich, t, useLang } from "../i18n";
import { api, apiBase, session } from "../lib/api";
import { useMeta } from "../lib/meta";
import { isNative } from "../lib/native";
import { GoogleButton } from "./Account";

const BUILT_IN_SERVER = !!(import.meta.env.VITE_API_BASE as string | undefined);

const FEATURES = [
  { icon: Search, title: "feat.diag.title", text: "feat.diag.text" },
  { icon: RouteIcon, title: "feat.paths.title", text: "feat.paths.text" },
  { icon: RefreshCw, title: "feat.review.title", text: "feat.review.text" },
  { icon: BookOpen, title: "feat.words.title", text: "feat.words.text" },
  { icon: ShieldCheck, title: "feat.parents.title", text: "feat.parents.text" },
] as const;

export function Welcome() {
  const { meta, error } = useMeta();
  useLang();
  if (session.family) return <Navigate to="/" replace />;
  return (
    <>
      <main className="page narrow">
        <div className="row between nowrap">
          <div className="row nowrap" style={{ gap: 10 }}>
            <span className="brand-mark">L</span>
            <b style={{ fontSize: "1.0625rem" }}>LernSelf</b>
          </div>
          <LangSwitch compact />
        </div>
        <section className="hero-panel">
          <h1>{t("welcome.title")}</h1>
          <p>{t("welcome.lead")}</p>
        </section>
        <div className="stack">
          <Link className="btn primary lg block" to="/register">
            {t("welcome.create")}
          </Link>
          <Link className="btn lg block" to="/login">
            {t("welcome.login")}
          </Link>
        </div>
        <section className="card stack loose">
          {FEATURES.map((f) => (
            <div key={f.title} className="feature">
              <span className="icon-box accent">
                <f.icon size={20} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <div className="stack tight" style={{ gap: 2 }}>
                <span className="title">{t(f.title)}</span>
                <span className="text">{t(f.text)}</span>
              </div>
            </div>
          ))}
        </section>
        {isNative && !apiBase() && (
          <div className="notice info">
            <div>{rich("welcome.firstApp", { link: <Link to="/server">{t("welcome.firstAppLink")}</Link> })}</div>
          </div>
        )}
        {error ? (
          <div className="notice bad">
            <div>
              {rich("welcome.noServer", { link: <Link to="/server">{t("welcome.noServerLink")}</Link> },
                { server: apiBase() || t("welcome.thisSite") })}
            </div>
          </div>
        ) : null}
        <p className="xsmall muted center">
          {meta && !meta.commercialMode && `${t("welcome.nonCommercial")} · `}
          {/* Store-Builds haben eine feste Serveradresse (VITE_API_BASE); dann keine Servereinstellungen zeigen */}
          {!BUILT_IN_SERVER && <Link to="/server">{t("welcome.serverSettings")}</Link>}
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
        <div className="row between nowrap">
          <Link to="/welcome" className="btn ghost" style={{ alignSelf: "flex-start" }}>
            <ChevronLeft size={18} /> {t("common.back")}
          </Link>
          <LangSwitch compact />
        </div>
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
  useLang();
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
    <AuthFrame title={t("login.title")}>
      <form onSubmit={submit} className="card stack loose">
        <div className="field">
          <label htmlFor="email">{t("login.email")}</label>
          <input id="email" className="input" type="email" autoComplete="email" required value={email}
            onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="pw">{t("login.password")}</label>
          <input id="pw" className="input" type="password" autoComplete="current-password" required value={password}
            onChange={(e) => setPassword(e.target.value)} />
        </div>
        {err && <div className="error">{err}</div>}
        <button className="btn primary lg block" disabled={busy}>
          {busy ? t("login.busy") : t("login.submit")}
        </button>
        <p className="center small"><Link to="/forgot-password">{t("account.forgot.link")}</Link></p>
        <GoogleButton consent={false} />
      </form>
      <p className="center small soft">
        {rich("login.noAccount", { link: <Link to="/register">{t("register.title")}</Link> })}
      </p>
    </AuthFrame>
  );
}

export function Register() {
  const nav = useNavigate();
  const { meta } = useMeta();
  useLang();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [consent, setConsent] = useState(false);
  const [adult, setAdult] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) return setErr(t("err.password"));
    if (!consent || !adult) return setErr(t("register.checkBoth"));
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
    <AuthFrame title={t("register.title")} sub={t("register.sub")}>
      <form onSubmit={submit} className="card stack loose">
        <div className="field">
          <label htmlFor="email">{t("register.email")}</label>
          <input id="email" className="input" type="email" autoComplete="email" required value={email}
            onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="pw">{t("register.password")}</label>
          <input id="pw" className="input" type="password" autoComplete="new-password" required minLength={8}
            value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <label className="check">
          <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} />
          <span>{t("register.adult")}</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>
            {rich("register.consent", { link: <Link to="/privacy" target="_blank">{t("register.consentLink")}</Link> })}
            {meta && (meta.tutorBackend !== "offline" || meta.aiPaths) && t("register.consentAi")}
          </span>
        </label>
        {err && <div className="error">{err}</div>}
        <button className="btn primary lg block" disabled={busy}>
          {busy ? t("register.busy") : t("register.submit")}
        </button>
        <GoogleButton consent={consent && adult} needConsent />
      </form>
    </AuthFrame>
  );
}
