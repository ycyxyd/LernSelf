import { Lock } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, session } from "../lib/api";

export function SetupPin() {
  const nav = useNavigate();
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(pin)) return setErr("PIN 是 4 到 6 位数字");
    if (pin !== pin2) return setErr("两次输入的 PIN 不一致");
    if (/^(\d)\1+$/.test(pin) || "0123456789".includes(pin) || "9876543210".includes(pin))
      return setErr("PIN 太简单，孩子容易猜到，请换一个");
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
          <h1>设置家长 PIN</h1>
          <p className="soft small">
            孩子在这台设备上学习时，设置、报告和 AI 对话记录都要输入 PIN 才能打开。请不要用孩子知道的数字。
          </p>
        </div>
        <form className="card stack loose" onSubmit={submit}>
          <div className="field">
            <label htmlFor="pin">PIN（4 到 6 位数字）</label>
            <input id="pin" className="input" type="password" inputMode="numeric" autoComplete="new-password"
              maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
          </div>
          <div className="field">
            <label htmlFor="pin2">再输入一次</label>
            <input id="pin2" className="input" type="password" inputMode="numeric" autoComplete="new-password"
              maxLength={6} value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, ""))} />
          </div>
          {err && <div className="error">{err}</div>}
          <button className="btn primary lg block" disabled={busy}>
            保存 PIN
          </button>
        </form>
      </div>
    </main>
  );
}
