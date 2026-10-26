import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";

export const AVATARS = ["🐼", "🦊", "🐰", "🐯", "🐨", "🐸", "🦁", "🐧", "🐳", "🦄", "🐶", "🐱"];
const AVATAR_BG = [
  "#e8f0ff",
  "#ffe6d6",
  "#ffe8f0",
  "#fff1c9",
  "#e9eef2",
  "#e2f5e8",
  "#fff0d6",
  "#e3f1ff",
  "#dff4f6",
  "#f1e8ff",
  "#f6ead9",
  "#ffeede",
];

export function Avatar({ i, size }: { i: number; size?: "sm" | "lg" }) {
  const idx = ((i % AVATARS.length) + AVATARS.length) % AVATARS.length;
  return (
    <span className={`avatar ${size ?? ""}`} style={{ background: AVATAR_BG[idx] }} aria-hidden="true">
      {AVATARS[idx]}
    </span>
  );
}

export function Stars({ n, max = 3, label = true }: { n: number; max?: number; label?: boolean }) {
  return (
    <span className="stars" aria-label={label ? `${n} 颗星` : undefined} role={label ? "img" : undefined}>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={i < n ? "on" : "off"} aria-hidden="true">
          ★
        </span>
      ))}
    </span>
  );
}

/** 小灯：LernSelf 原创的吉祥物，一盏会说话的小台灯。 */
export function Mascot({ size = 56, mood = "happy" }: { size?: number; mood?: "happy" | "think" | "cheer" }) {
  return (
    <svg className="mascot" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="27" r="22" fill="#ffd166" opacity="0.35" />
      <path d="M14 30 C14 14 50 14 50 30 L46 40 L18 40 Z" fill="#ffb703" stroke="#2b2118" strokeWidth="3" strokeLinejoin="round" />
      <rect x="22" y="40" width="20" height="7" rx="3" fill="#ffffff" stroke="#2b2118" strokeWidth="3" />
      <rect x="25" y="47" width="14" height="7" rx="3" fill="#13897c" stroke="#2b2118" strokeWidth="3" />
      {mood === "think" ? (
        <>
          <circle cx="25" cy="28" r="2.6" fill="#2b2118" />
          <circle cx="39" cy="28" r="2.6" fill="#2b2118" />
          <path d="M27 34 L37 34" stroke="#2b2118" strokeWidth="2.6" strokeLinecap="round" />
        </>
      ) : (
        <>
          <path d="M22 28 Q25 24 28 28" stroke="#2b2118" strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <path d="M36 28 Q39 24 42 28" stroke="#2b2118" strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <path
            d={mood === "cheer" ? "M25 32 Q32 40 39 32 Z" : "M26 33 Q32 37 38 33"}
            stroke="#2b2118"
            strokeWidth="2.6"
            fill={mood === "cheer" ? "#e85d50" : "none"}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      <circle cx="20" cy="33" r="2.4" fill="#e85d50" opacity="0.5" />
      <circle cx="44" cy="33" r="2.4" fill="#e85d50" opacity="0.5" />
      <path d="M32 6 L32 2 M48 12 L51 9 M16 12 L13 9" stroke="#ffb703" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function Loading({ text = "加载中…" }: { text?: string }) {
  return (
    <div className="loading" role="status">
      <div className="spin" />
      <span>{text}</span>
    </div>
  );
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const msg = error instanceof Error ? error.message : String(error);
  return (
    <div className="notice bad" role="alert">
      <div>{msg}</div>
      {onRetry && (
        <button className="btn" style={{ marginTop: 10 }} onClick={onRetry}>
          再试一次
        </button>
      )}
    </div>
  );
}

export function TopBar({
  title,
  back,
  right,
}: {
  title?: ReactNode;
  back?: string | true;
  right?: ReactNode;
}) {
  const nav = useNavigate();
  return (
    <header className="topbar">
      <div className="topbar-inner">
        {back &&
          (back === true ? (
            <button className="btn icon ghost" onClick={() => nav(-1)} aria-label="返回">
              ←
            </button>
          ) : (
            <Link className="btn icon ghost" to={back} aria-label="返回">
              ←
            </Link>
          ))}
        <div className="topbar-title">{title}</div>
        {right}
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <Link to="/about">关于与许可</Link>
      <Link to="/privacy">隐私说明</Link>
      <Link to="/imprint">Impressum</Link>
    </footer>
  );
}

/** 通用异步加载 */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    fn()
      .then((d) => alive && setData(d))
      .catch((e) => alive && setError(e))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { data, error, loading, reload: () => setTick((t) => t + 1), setData };
}

const CONFETTI_COLORS = ["#ffb703", "#13897c", "#e85d50", "#3b7ff0", "#7e57e8"];

export function Confetti({ show }: { show: boolean }) {
  const [pieces, setPieces] = useState<{ left: number; delay: number; color: string }[]>([]);
  useEffect(() => {
    if (!show) return;
    setPieces(
      Array.from({ length: 36 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.5,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      })),
    );
    const t = setTimeout(() => setPieces([]), 2400);
    return () => clearTimeout(t);
  }, [show]);
  if (!pieces.length) return null;
  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((p, i) => (
        <i key={i} style={{ left: `${p.left}%`, animationDelay: `${p.delay}s`, background: p.color }} />
      ))}
    </div>
  );
}

export const SUBJECT_ICON: Record<string, string> = { math: "🔢", chinese: "📖", english: "🔤", physics: "🔭" };

export function Modal({ children, onClose }: { children: ReactNode; onClose?: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose?.();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="modal-card">{children}</div>
    </div>
  );
}
