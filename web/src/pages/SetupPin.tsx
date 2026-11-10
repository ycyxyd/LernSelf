import { Lock } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { t, useLang } from "../i18n";
import { api, session } from "../lib/api";

export function SetupPin() {
  const nav = useNavigate();
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useLang();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(pin)) return setErr(t("err.pin"));
    if (pin !== pin2) return setErr(t("pin.mismatch"));
    if (/^(\d)\1+$/.test(pin) || "0123456789".includes(pin) || "9876543210".includes(pin))
      return setErr(t("pin.weak"));
    setBusy(true);
    setErr("");
    try {
      const r = await api.setPin(pin);
      session.setParent(r.token);
      const fam = await api.family();
      nav(fam.children.length ? "/parent" : "/parent?add=1", { replace: true });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-wrap">
      <div className="auth-card">
        <span className="icon-box accent">
          <Lock size={20} strokeWidth={1.8} aria-hidden="true" />
        </span>
        <div className="page-head">
          <h1>{t("pin.setupTitle")}</h1>
          <p className="soft small">{t("pin.setupText")}</p>
        </div>
        <form className="card stack loose" onSubmit={submit}>
          <div className="field">
            <label htmlFor="pin">{t("pin.label")}</label>
            <input id="pin" className="input" type="password" inputMode="numeric" autoComplete="new-password"
              maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
          </div>
          <div className="field">
            <label htmlFor="pin2">{t("pin.repeat")}</label>
            <input id="pin2" className="input" type="password" inputMode="numeric" autoComplete="new-password"
              maxLength={6} value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, ""))} />
          </div>
          {err && <div className="error">{err}</div>}
          <button className="btn primary lg block" disabled={busy}>
            {t("pin.save")}
          </button>
        </form>
      </div>
    </main>
  );
}
