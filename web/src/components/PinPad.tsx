import { useState } from "react";
import { api, session } from "../lib/api";
import { Modal } from "./ui";

/** 进入家长区之前输入 PIN。孩子用同一台设备学习，所以设置和报告都放在 PIN 后面。 */
export function PinPad({ onOk, onClose, title = "家长验证" }: { onOk: () => void; onClose: () => void; title?: string }) {
  const [pin, setPin] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(p: string) {
    setBusy(true);
    setErr("");
    try {
      const r = await api.parentSession(p);
      session.setParent(r.token, r.ttl);
      onOk();
    } catch (e) {
      setErr((e as Error).message);
      setPin("");
    } finally {
      setBusy(false);
    }
  }

  function press(k: string) {
    if (busy) return;
    if (k === "⌫") return setPin((p) => p.slice(0, -1));
    if (k === "ok") return pin.length >= 4 && submit(pin);
    const next = (pin + k).slice(0, 6);
    setPin(next);
  }

  return (
    <Modal onClose={onClose}>
      <h2 className="center">{title}</h2>
      <p className="center muted">请家长输入 PIN（4 到 6 位数字）</p>
      <div className="pin-dots" aria-label={`已输入 ${pin.length} 位`}>
        {Array.from({ length: Math.max(4, pin.length) }, (_, i) => (
          <i key={i} className={i < pin.length ? "on" : ""} />
        ))}
      </div>
      <input
        className="sr-only"
        aria-label="PIN"
        inputMode="numeric"
        autoFocus
        value={pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
        onKeyDown={(e) => e.key === "Enter" && pin.length >= 4 && submit(pin)}
      />
      {err && <div className="error center">{err}</div>}
      <div className="keypad" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "ok"].map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => press(k)}
            disabled={busy || (k === "ok" && pin.length < 4)}
            aria-label={k === "⌫" ? "删除" : k === "ok" ? "确定" : k}
            style={k === "ok" ? { background: "var(--primary)", color: "var(--primary-ink)" } : undefined}
          >
            {k === "ok" ? "确定" : k}
          </button>
        ))}
      </div>
      <button className="btn ghost block" style={{ marginTop: 10 }} onClick={onClose}>
        取消
      </button>
    </Modal>
  );
}
