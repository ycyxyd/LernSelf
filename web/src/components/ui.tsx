import {
  Atom,
  BookOpen,
  BookOpenText,
  Calculator,
  ChevronLeft,
  House,
  Languages,
  Map as MapIcon,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";

/** 头像：昵称第一个字 + 家长选的颜色（12 种）。 */
export const AVATAR_COLORS = [
  "#2D5BE3", "#12795A", "#B54708", "#7A4CE0", "#C11574", "#0E7090",
  "#475467", "#B42318", "#3B7C0F", "#155EEF", "#C4320A", "#6941C6",
];

export function avatarStyle(i: number) {
  const c = AVATAR_COLORS[((i % AVATAR_COLORS.length) + AVATAR_COLORS.length) % AVATAR_COLORS.length];
  return {
    background: `color-mix(in srgb, ${c} 14%, var(--surface))`,
    color: `color-mix(in srgb, ${c} 80%, var(--text))`,
    borderColor: `color-mix(in srgb, ${c} 25%, var(--line))`,
  };
}

export function Avatar({ i, name, size }: { i: number; name: string; size?: "sm" | "lg" }) {
  return (
    <span className={`avatar ${size ?? ""}`} style={avatarStyle(i)} aria-hidden="true">
      {Array.from(name.trim())[0] ?? "?"}
    </span>
  );
}

/** 掌握度：3 个点。 */
export function Mastery({ n, max = 3 }: { n: number; max?: number }) {
  return (
    <span className="dots" role="img" aria-label={`掌握度 ${n} / ${max}`}>
      {Array.from({ length: max }, (_, i) => (
        <i key={i} className={i < n ? "on" : ""} />
      ))}
    </span>
  );
}

export const SUBJECT_ICON: Record<string, LucideIcon> = {
  math: Calculator,
  chinese: BookOpenText,
  english: Languages,
  physics: Atom,
};

export function SubjectIcon({ id, size = 18 }: { id: string; size?: number }) {
  const I = SUBJECT_ICON[id] ?? BookOpen;
  return <I size={size} strokeWidth={1.8} aria-hidden="true" />;
}

export function Loading({ text = "加载中" }: { text?: string }) {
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
      <div className="grow">{msg}</div>
      {onRetry && (
        <button className="btn" onClick={onRetry}>
          重试
        </button>
      )}
    </div>
  );
}

export function TopBar({
  title,
  sub,
  back,
  right,
  wide,
}: {
  title?: ReactNode;
  sub?: ReactNode;
  back?: string | true;
  right?: ReactNode;
  wide?: boolean;
}) {
  const nav = useNavigate();
  return (
    <header className={`topbar ${wide ? "wide" : ""}`}>
      <div className="topbar-inner">
        {back &&
          (back === true ? (
            <button className="btn icon ghost" onClick={() => nav(-1)} aria-label="返回">
              <ChevronLeft size={22} />
            </button>
          ) : (
            <Link className="btn icon ghost" to={back} aria-label="返回">
              <ChevronLeft size={22} />
            </Link>
          ))}
        <div className="topbar-title">
          {title && <b>{title}</b>}
          {sub && <span>{sub}</span>}
        </div>
        {right && <div className="topbar-right">{right}</div>}
      </div>
    </header>
  );
}

const TABS = [
  { to: "", label: "今日", icon: House, end: true },
  { to: "/words", label: "单词", icon: BookOpen, end: false },
  { to: "/courses", label: "课程", icon: MapIcon, end: false },
  { to: "/me", label: "我的", icon: UserRound, end: false },
];

/** 孩子端外框：手机上底部四个标签，宽屏上左侧导航。 */
export function ChildShell({ cid, children }: { cid: string; children: ReactNode }) {
  const base = `/learn/${cid}`;
  return (
    <div className="shell with-tabs">
      <nav className="siderail" aria-label="主导航">
        <div className="brand">
          <span className="brand-mark">L</span>
          LernSelf
        </div>
        {TABS.map((t) => (
          <NavLink key={t.label} to={base + t.to} end={t.end} className={({ isActive }) => `nav ${isActive ? "active" : ""}`}>
            <t.icon size={20} strokeWidth={1.8} aria-hidden="true" />
            {t.label}
          </NavLink>
        ))}
      </nav>
      <div className="shell-main">{children}</div>
      <nav className="tabbar" aria-label="主导航">
        {TABS.map((t) => (
          <NavLink key={t.label} to={base + t.to} end={t.end} className={({ isActive }) => (isActive ? "active" : "")}>
            <t.icon size={22} strokeWidth={1.8} aria-hidden="true" />
            {t.label}
          </NavLink>
        ))}
      </nav>
    </div>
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

export function Modal({ children, onClose, label }: { children: ReactNode; onClose?: () => void; label?: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose?.();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={label}
      onClick={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="modal-card">{children}</div>
    </div>
  );
}

export function greeting(): string {
  const h = new Date().getHours();
  if (h < 11) return "早上好";
  if (h < 14) return "中午好";
  if (h < 18) return "下午好";
  return "晚上好";
}

export function todayLabel(): string {
  const d = new Date();
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 星期${"日一二三四五六"[d.getDay()]}`;
}
