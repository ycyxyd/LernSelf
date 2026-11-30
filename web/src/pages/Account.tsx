import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { LangSwitch } from "../components/ui";
import { t, useLang } from "../i18n";
import { api, session } from "../lib/api";
import { isNative } from "../lib/native";

function Frame({ title, children }: { title: string; children: React.ReactNode }) {
  useLang();
  return (
    <main className="auth-wrap">
      <div className="auth-card">
        <div className="row between nowrap">
          <Link to="/login" className="btn ghost">{t("account.toLogin")}</Link>
          <LangSwitch compact />
        </div>
        <div className="page-head"><h1>{title}</h1></div>
        {children}
      </div>
    </main>
  );
}

export function ForgotPassword() {
  useLang();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await api.forgotPassword(email);
      setSent(true);
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Frame title={t("account.forgot.title")}>
      {sent ? (
        <div className="notice info" role="status">{t("account.forgot.sent")}</div>
      ) : (
        <form onSubmit={submit} className="card stack loose">
          <p className="soft small">{t("account.forgot.text")}</p>
          <div className="field">
            <label htmlFor="email">{t("login.email")}</label>
            <input id="email" className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          {err && <div className="error">{err}</div>}
          <button className="btn primary lg block" disabled={busy}>{t("account.forgot.send")}</button>
        </form>
      )}
    </Frame>
  );
}

export function ResetPassword() {
  useLang();
  const [q] = useSearchParams();
  const token = q.get("token") ?? "";
  const [pw, setPw] = useState("");
  const [done, setDone] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pw.length < 8) return setErr(t("err.password"));
    setBusy(true);
    setErr("");
    try {
      await api.resetPassword(token, pw);
      setDone(true);
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Frame title={t("account.reset.title")}>
      {done ? (
        <div className="stack">
          <div className="notice info" role="status">{t("account.reset.done")}</div>
          <Link className="btn primary lg block" to="/login">{t("account.toLogin")}</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="card stack loose">
          <div className="field">
            <label htmlFor="pw">{t("account.reset.new")}</label>
            <input id="pw" className="input" type="password" autoComplete="new-password" required minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} />
          </div>
          {err && <div className="error">{err}</div>}
          <button className="btn primary lg block" disabled={busy || !token}>{t("account.reset.submit")}</button>
        </form>
      )}
    </Frame>
  );
}

export function VerifyEmail() {
  useLang();
  const [q] = useSearchParams();
  const [state, setState] = useState<"working" | "ok" | "fail">("working");
  useEffect(() => {
    let live = true;
    api.verifyEmail(q.get("token") ?? "").then(() => live && setState("ok"), () => live && setState("fail"));
    return () => { live = false; };
  }, [q]);
  return (
    <Frame title={t("account.verify.title")}>
      <div className={`notice ${state === "fail" ? "warn" : "info"}`} role="status">
        {state === "working" ? t("account.verify.working") : state === "ok" ? t("account.verify.ok") : t("account.verify.fail")}
      </div>
      <Link className="btn primary lg block" to="/">{t("common.back")}</Link>
    </Frame>
  );
}

/** Ziel der Google-Weiterleitung. Token oder Fehler stehen im Fragment (kommt nicht in Server-Logs). */
export function AuthCallback() {
  useLang();
  const nav = useNavigate();
  const [err, setErr] = useState("");
  useEffect(() => {
    const p = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    history.replaceState(null, "", "/auth/callback");
    const token = p.get("token");
    if (token) {
      session.family = token;
      nav(p.get("pin") === "1" ? "/" : "/setup-pin", { replace: true });
    } else {
      setErr(p.get("error") || "auth.google_failed");
    }
  }, [nav]);
  return (
    <Frame title={t("login.title")}>
      {err && <div className="error" role="alert">{t("account.callback.fail")}</div>}
    </Frame>
  );
}

/** Google-Anmeldung. Nur im Web, nur wenn der Server sie eingerichtet hat. Neue Konten brauchen die Einwilligung. */
export function GoogleButton({ consent, needConsent }: { consent: boolean; needConsent?: boolean }) {
  useLang();
  const [enabled, setEnabled] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (isNative) return;
    api.googleConfig().then((c) => setEnabled(c.enabled), () => setEnabled(false));
  }, []);
  if (!enabled) return null;
  async function go() {
    if (needConsent && !consent) return setErr(t("account.google.consent"));
    setErr("");
    try {
      const r = await api.googleStart(consent);
      window.location.assign(r.url);
    } catch (x) {
      setErr((x as Error).message);
    }
  }
  return (
    <div className="stack">
      <div className="center small soft">{t("account.or")}</div>
      <button type="button" className="btn lg block" onClick={go}>{t("account.google")}</button>
      {err && <div className="error">{err}</div>}
    </div>
  );
}
