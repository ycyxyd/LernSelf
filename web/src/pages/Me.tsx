import { ChevronRight, ClipboardCheck, CreditCard, FileText, Languages, Lock, Palette, Scale, Server, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { PinPad } from "../components/PinPad";
import { Avatar, ChildShell, ErrorBox, Footer, Loading, useLoad } from "../components/ui";
import { LANG_NAMES, t, useLang, type Key, type Lang } from "../i18n";
import { api, session } from "../lib/api";
import { TreasureCard } from "../components/TreasureCard";
import { applyTheme, rememberChildTheme } from "../lib/theme";

export function Me() {
  const { cid = "" } = useParams();
  const nav = useNavigate();
  const lang = useLang();
  const home = useLoad(() => api.home(cid), [cid]);
  const [pin, setPin] = useState(false);

  const rows = [
    { to: "/", icon: Users, title: t("me.switch"), meta: t("me.switchMeta") },
    { to: `/learn/${cid}/diagnose`, icon: ClipboardCheck, title: t("me.diag"), meta: t("me.diagMeta") },
    { to: `/learn/${cid}/membership`, icon: CreditCard, title: t("membership.title"), meta: t("membership.premium") },
  ];
  const info = [
    { to: "/about", icon: Scale, title: t("footer.about") },
    { to: "/privacy", icon: FileText, title: t("footer.privacy") },
    { to: "/server", icon: Server, title: t("welcome.serverSettings") },
  ];

  return (
    <ChildShell cid={cid}>
      <main className="page">
        <h1>{t("me.title")}</h1>
        {home.loading && !home.data && <Loading />}
        {!!home.error && <ErrorBox error={home.error} onRetry={home.reload} />}
        {home.data && (
          <section className="card row nowrap">
            <Avatar i={home.data.child.avatar} name={home.data.child.nickname} size="lg" />
            <div className="grow">
              <h2>{home.data.child.nickname}</h2>
              <div className="small soft">
                {t("me.sub", { grade: home.data.gradeLabel, days: t("home.days", { n: home.data.streak }) })}
              </div>
            </div>
          </section>
        )}
        <TreasureCard cid={cid} />
        {home.data?.child.theme && (
          <StylePicker cid={cid} theme={home.data.child.theme} onChanged={home.reload} />
        )}
        <div className="stack">
          {rows.map((r) => (
            <Link key={r.title} className="list-row" to={r.to}>
              <span className="icon-box">
                <r.icon size={20} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <div className="grow">
                <div className="title">{r.title}</div>
                <div className="meta">{r.meta}</div>
              </div>
              <ChevronRight size={18} className="chev" aria-hidden="true" />
            </Link>
          ))}
          <button className="list-row" onClick={() => (session.parent ? nav("/parent") : setPin(true))}>
            <span className="icon-box">
              <Lock size={20} strokeWidth={1.8} aria-hidden="true" />
            </span>
            <div className="grow">
              <div className="title">{t("me.parent")}</div>
              <div className="meta">{t("me.parentMeta")}</div>
            </div>
            <ChevronRight size={18} className="chev" aria-hidden="true" />
          </button>
          <div className="list-row" aria-live="polite">
            <span className="icon-box">
              <Languages size={20} strokeWidth={1.8} aria-hidden="true" />
            </span>
            <div className="grow">
              <div className="title">{t("me.language", { lang: LANG_NAMES[lang as Lang] })}</div>
              <div className="meta">{t("me.languageMeta")}</div>
            </div>
          </div>
        </div>
        <section className="card flush">
          <div className="rows">
            {info.map((r) => (
              <Link key={r.title} className="r" to={r.to}>
                <r.icon size={18} strokeWidth={1.8} aria-hidden="true" />
                <span className="grow">{r.title}</span>
                <ChevronRight size={18} className="chev" aria-hidden="true" style={{ color: "var(--muted-icon)" }} />
              </Link>
            ))}
          </div>
        </section>
      </main>
      <Footer />
      {pin && (
        <PinPad
          onClose={() => setPin(false)}
          onOk={() => {
            setPin(false);
            nav("/parent");
          }}
        />
      )}
    </ChildShell>
  );
}

function StylePicker({ cid, theme, onChanged }: { cid: string; theme: NonNullable<import("../lib/types").ChildBrief["theme"]>; onChanged: () => void }) {
  useLang();
  // Direktlink auf diese Seite: Stil des Kindes sofort anwenden
  useEffect(() => {
    rememberChildTheme(cid, theme);
    applyTheme(theme);
  }, [cid, theme.stage, theme.style]);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState<unknown>(null);
  async function pick(style: string) {
    if (style === theme.style || busy) return;
    setBusy(style);
    setErr(null);
    try {
      const next = await api.setStyle(cid, style);
      rememberChildTheme(cid, next);
      applyTheme(next);
      onChanged();
    } catch (e) {
      setErr(e);
    } finally {
      setBusy("");
    }
  }
  return (
    <section className="card stack" aria-label={t("style.title")}>
      <div className="row between">
        <h2>{t("style.title")}</h2>
        <Palette size={18} aria-hidden="true" />
      </div>
      <p className="small soft">{t("style.meta")}</p>
      <div className="pills" role="radiogroup" aria-label={t("style.title")}>
        {theme.styles.map((s) => (
          <button key={s} role="radio" aria-checked={s === theme.style} aria-pressed={s === theme.style} disabled={!!busy}
            onClick={() => pick(s)}>
            {t(`style.${s}` as Key)}
          </button>
        ))}
      </div>
      {!!err && <ErrorBox error={err} />}
    </section>
  );
}
