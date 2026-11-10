import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { TopBar } from "../components/ui";
import { t, useLang } from "../i18n";
import { apiBase, customApiBase, session, setApiBase } from "../lib/api";
import { useMeta } from "../lib/meta";

/** Die App muss wissen, wo der Lernserver ist. Im Web liegt er meist auf derselben Adresse. */
export function ServerSettings() {
  const nav = useNavigate();
  const { reload } = useMeta();
  const [url, setUrl] = useState(customApiBase());
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  useLang();

  async function test(target: string) {
    setBusy(true);
    setMsg("");
    try {
      const r = await fetch(`${target.replace(/\/+$/, "")}/api/health`);
      const j = await r.json();
      setMsg(r.ok && j.ok ? t("server.ok", { topics: j.topics, questions: j.questions }) : t("server.bad"));
      return r.ok && j.ok;
    } catch {
      setMsg(t("server.unreachable"));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveUrl() {
    const v = url.trim();
    if (v && !/^https?:\/\//.test(v)) return setMsg(t("server.https"));
    if (v && !(await test(v))) return;
    const changed = v !== customApiBase();
    setApiBase(v || null);
    if (changed) session.logout();
    reload();
    nav("/welcome");
  }

  return (
    <>
      <TopBar title={t("server.title")} back />
      <main className="page narrow">
        <section className="card stack loose">
          <p className="small soft">{t("server.current", { server: apiBase() || t("welcome.thisSite") })}</p>
          <div className="field">
            <label htmlFor="srv">{t("server.label")}</label>
            <input id="srv" className="input" placeholder="https://learn.example.de" value={url}
              onChange={(e) => setUrl(e.target.value)} inputMode="url" autoCapitalize="off" autoCorrect="off" />
          </div>
          <p className="xsmall muted">{t("server.hint")}</p>
          {msg && <div className="notice info">{msg}</div>}
          <div className="row end">
            <button className="btn" disabled={busy || !url.trim()} onClick={() => test(url)}>
              {t("server.test")}
            </button>
            <button className="btn primary" disabled={busy} onClick={saveUrl}>
              {t("common.save")}
            </button>
          </div>
        </section>
      </main>
    </>
  );
}
