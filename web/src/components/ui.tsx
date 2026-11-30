import {
  Atom,
  BookOpen,
  BookOpenText,
  Calculator,
  ChevronLeft,
  ClipboardCheck,
  FlaskConical,
  Globe,
  House,
  Landmark,
  Languages,
  Leaf,
  Map as MapIcon,
  Monitor,
  NotebookPen,
  Scale,
  Sprout,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { LANG_NAMES, LANGS, locale, setLang, t, useLang, type Lang } from "../i18n";

/** Avatar: erster Buchstabe des Spitznamens und eine der 12 Farben. */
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

/** Lernstand: 3 Punkte. */
export function Mastery({ n, max = 3 }: { n: number; max?: number }) {
  useLang();
  return (
    <span className="dots" role="img" aria-label={t("mastery.aria", { n, max })}>
      {Array.from({ length: max }, (_, i) => (
        <i key={i} className={i < n ? "on" : ""} />
      ))}
    </span>
  );
}

export const SUBJECT_ICON: Record<string, LucideIcon> = {
  math: Calculator,
  german: BookOpenText,
  chinese: BookOpenText,
  english: Languages,
  french: Languages,
  latin: Languages,
  physics: Atom,
  chemistry: FlaskConical,
  biology: Leaf,
  sachunterricht: Sprout,
  history: Landmark,
  geography: Globe,
  computer: Monitor,
  politics: Scale,
  other: NotebookPen,
};

export function SubjectIcon({ id, size = 18 }: { id: string; size?: number }) {
  const I = SUBJECT_ICON[id] ?? BookOpen;
  return <I size={size} strokeWidth={1.8} aria-hidden="true" />;
}

export function Loading({ text }: { text?: string }) {
  useLang();
  return (
    <div className="loading" role="status">
      <div className="spin" />
      <span>{text ?? t("common.loading")}</span>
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
          {t("common.retry")}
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
  useLang();
  return (
    <header className={`topbar ${wide ? "wide" : ""}`}>
      <div className="topbar-inner">
        {back &&
          (back === true ? (
            <button className="btn icon ghost" onClick={() => nav(-1)} aria-label={t("common.back")}>
              <ChevronLeft size={22} />
            </button>
          ) : (
            <Link className="btn icon ghost" to={back} aria-label={t("common.back")}>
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
  { to: "", label: "nav.today", icon: House, end: true },
  { to: "/courses", label: "nav.courses", icon: MapIcon, end: false },
  { to: "/diagnose", label: "nav.test", icon: ClipboardCheck, end: true },
  { to: "/words", label: "nav.words", icon: BookOpen, end: false },
  { to: "/me", label: "nav.me", icon: UserRound, end: false },
] as const;

/** Rahmen im Kinderbereich: auf dem Handy vier Tabs unten, breit eine Leiste links. */
export function ChildShell({ cid, children }: { cid: string; children: ReactNode }) {
  const base = `/learn/${cid}`;
  useLang();
  return (
    <div className="shell with-tabs">
      <nav className="siderail" aria-label={t("nav.main")}>
        <div className="brand">
          <span className="brand-mark">L</span>
          LernSelf
        </div>
        {TABS.map((tab) => (
          <NavLink key={tab.label} to={base + tab.to} end={tab.end} className={({ isActive }) => `nav ${isActive ? "active" : ""}`}>
            <tab.icon size={20} strokeWidth={1.8} aria-hidden="true" />
            {t(tab.label)}
          </NavLink>
        ))}
      </nav>
      <div className="shell-main">{children}</div>
      <nav className="tabbar" aria-label={t("nav.main")}>
        {TABS.map((tab) => (
          <NavLink key={tab.label} to={base + tab.to} end={tab.end} className={({ isActive }) => (isActive ? "active" : "")}>
            <tab.icon size={22} strokeWidth={1.8} aria-hidden="true" />
            {t(tab.label)}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

export function Footer() {
  useLang();
  return (
    <footer className="footer">
      <Link to="/about">{t("footer.about")}</Link>
      <Link to="/privacy">{t("footer.privacy")}</Link>
      <Link to="/imprint">{t("footer.imprint")}</Link>
    </footer>
  );
}

/** Sprachauswahl für dieses Gerät. */
export function LangSwitch({ compact }: { compact?: boolean }) {
  const lang = useLang();
  return (
    <div className="segmented lang-switch" role="radiogroup" aria-label={t("lang.label")}>
      {LANGS.map((l) => (
        <button key={l} role="radio" aria-checked={l === lang} aria-selected={l === lang} lang={l}
          onClick={() => setLang(l as Lang)}>
          {compact ? l.toUpperCase() : LANG_NAMES[l]}
        </button>
      ))}
    </div>
  );
}

/** Daten laden; lädt neu, wenn sich die Sprache ändert. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const lang = useLang();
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
  }, [...deps, tick, lang]);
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
  if (h < 11) return t("greet.morning");
  if (h < 14) return t("greet.noon");
  if (h < 18) return t("greet.afternoon");
  return t("greet.evening");
}

export function todayLabel(): string {
  return new Date().toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" });
}
