import { Delete } from "lucide-react";
import { useState } from "react";
import { t, useLang } from "../i18n";
import { api, session } from "../lib/api";
import { Modal } from "./ui";

/** PIN vor dem Elternbereich. Kinder lernen am selben Gerät, deshalb liegen Einstellungen und Berichte hinter der PIN. */
export function PinPad({ onOk, onClose, title }: { onOk: () => void; onClose: () => void; title?: string }) {
  useLang();
  title = title ?? t("pinpad.title");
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
        <p className="small muted">{t("pinpad.hint")}</p>
      </div>
      <div className="pin-dots" aria-label={t("pinpad.entered", { n: pin.length })}>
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
            aria-label={k === "⌫" ? t("pinpad.delete") : k === "ok" ? t("pinpad.ok") : k}
            style={k === "ok" ? { background: "var(--accent)", color: "var(--accent-ink)", borderColor: "var(--accent)", fontSize: "1rem" } : undefined}
          >
            {k === "ok" ? t("pinpad.ok") : k === "⌫" ? <Delete size={20} aria-hidden="true" /> : k}
          </button>
        ))}
      </div>
      <button className="btn ghost block" onClick={onClose}>
        {t("common.cancel")}
      </button>
    </Modal>
  );
}
