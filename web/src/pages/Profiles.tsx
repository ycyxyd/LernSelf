import { ChevronRight, Lock } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { PinPad } from "../components/PinPad";
import { Avatar, ErrorBox, Footer, LangSwitch, Loading, useLoad } from "../components/ui";
import { rememberChildLang, t, useLang } from "../i18n";
import { applyTheme, rememberChildTheme } from "../lib/theme";
import { api, session } from "../lib/api";
import { gradeLabel, useMeta } from "../lib/meta";

export function Profiles() {
  const nav = useNavigate();
  const { meta } = useMeta();
  const { data, error, loading, reload } = useLoad(() => api.family(), []);
  const [pin, setPin] = useState(false);

  function goParent() {
    if (!data?.hasPin) return nav("/setup-pin");
    if (session.parent) return nav("/parent");
    setPin(true);
  }

  return (
    <>
      <main className="page narrow">
        <div className="row between nowrap">
          <div className="row nowrap" style={{ gap: 10 }}>
            <span className="brand-mark">L</span>
            <b style={{ fontSize: "1.0625rem" }}>LernSelf</b>
          </div>
          <LangSwitch compact />
        </div>
        <div className="page-head">
          <h1>{t("profiles.title")}</h1>
          <p className="soft small">{t("profiles.sub")}</p>
        </div>
        {loading && <Loading />}
        {!!error && <ErrorBox error={error} onRetry={reload} />}
        {data && data.emailVerified === false && <VerifyBanner />}
        {data && (
          <div className="stack">
            {data.children.map((c) => (
              <button
                key={c.id}
                className="list-row"
                onClick={() => {
                  session.childId = c.id;
                  rememberChildLang(c.id, c.lang);
                  rememberChildTheme(c.id, c.theme);
                  applyTheme(c.theme ?? null);
                  nav(`/learn/${c.id}`);
                }}
              >
                <Avatar i={c.avatar} name={c.nickname} />
                <div className="grow">
                  <div className="title">{c.nickname}</div>
                  <div className="meta">{gradeLabel(meta, c.grade)}</div>
                </div>
                <ChevronRight size={18} className="chev" aria-hidden="true" />
              </button>
            ))}
            {data.children.length === 0 && (
              <div className="card stack">
                <p className="soft">{t("profiles.empty")}</p>
                <button className="btn primary" onClick={goParent}>
                  {t("profiles.add")}
                </button>
              </div>
            )}
          </div>
        )}
        <button className="list-row" onClick={goParent}>
          <span className="icon-box">
            <Lock size={20} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div className="grow">
            <div className="title">{t("profiles.parent")}</div>
            <div className="meta">{t("profiles.parentMeta")}</div>
          </div>
          <ChevronRight size={18} className="chev" aria-hidden="true" />
        </button>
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
    </>
  );
}

function VerifyBanner() {
  useLang();
  const [state, setState] = useState<"idle" | "sent" | "err">("idle");
  async function resend() {
    try {
      await api.verifySend();
      setState("sent");
    } catch {
      setState("err");
    }
  }
  return (
    <div className="notice info" role="status" data-testid="verify-banner">
      <div className="stack tight">
        <span>{t("account.verify.banner")}</span>
        {state === "sent" ? <span className="small soft">{t("account.verify.resent")}</span> : (
          <button className="btn" onClick={resend}>{t("account.verify.resend")}</button>
        )}
      </div>
    </div>
  );
}
