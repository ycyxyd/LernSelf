import { Delete } from "lucide-react";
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
    setPin((p) => (p + k).slice(0, 6));
  }

  return (
    <Modal onClose={onClose} label={title}>
      <div className="stack tight center">
        <h2>{title}</h2>
        <p className="small muted">输入 4 到 6 位家长 PIN</p>
      </div>
      <div className="pin-dots" aria-label={`已输入 ${pin.length} 位`}>
        {Array.from({ length: Math.max(4, pin.length) }, (_, i) => (
          <i key={i} className={i < pin.length ? "on" : ""} />
        ))}
      </div>
      <input className="sr-only" aria-label="PIN" inputMode="numeric" autoFocus value={pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
        onKeyDown={(e) => e.key === "Enter" && pin.length >= 4 && submit(pin)} />
      {err && <div className="error center">{err}</div>}
      <div className="keypad" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "ok"].map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => press(k)}
            disabled={busy || (k === "ok" && pin.length < 4)}
            aria-label={k === "⌫" ? "删除" : k === "ok" ? "确定" : k}
            style={k === "ok" ? { background: "var(--accent)", color: "var(--accent-ink)", borderColor: "var(--accent)", fontSize: "1rem" } : undefined}
          >
            {k === "ok" ? "确定" : k === "⌫" ? <Delete size={20} aria-hidden="true" /> : k}
          </button>
        ))}
      </div>
      <button className="btn ghost block" onClick={onClose}>
        取消
      </button>
    </Modal>
  );
}
