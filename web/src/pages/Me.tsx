import { ChevronRight, ClipboardCheck, CreditCard, FileText, Languages, Lock, Scale, Server, Users } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { PinPad } from "../components/PinPad";
import { Avatar, ChildShell, ErrorBox, Footer, Loading, useLoad } from "../components/ui";
import { LANG_NAMES, t, useLang, type Lang } from "../i18n";
import { api, session } from "../lib/api";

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
