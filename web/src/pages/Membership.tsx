import { CreditCard, Gift, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useParams } from "react-router-dom";
import { PinPad } from "../components/PinPad";
import { ChildShell, ErrorBox, Loading, useLoad } from "../components/ui";
import { fmtDate, t, useLang } from "../i18n";
import { api, session } from "../lib/api";

export function Membership() {
  useLang();
  const { cid = "" } = useParams();
  const membership = useLoad(() => api.membership(), []);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [pin, setPin] = useState<"" | "checkout" | "manage">("");

  async function redeem() {
    if (!code.trim() || busy) return;
    setBusy(true);
    setMessage("");
    try {
      await api.redeemMembership(code);
      setCode("");
      setMessage(t("membership.redeemed"));
      membership.reload();
    } catch (e) {
      setMessage((e as Error).message || t("membership.codeError"));
    } finally {
      setBusy(false);
    }
  }

  async function checkout() {
    setBusy(true);
    setMessage("");
    try {
      const result = await api.checkoutMembership();
      if (!result.url.startsWith("https://")) throw new Error(t("membership.paymentError"));
      window.location.assign(result.url);
    } catch (e) {
      setMessage((e as Error).message || t("membership.paymentError"));
      setBusy(false);
    }
  }

  async function manage() {
    setBusy(true);
    setMessage("");
    try {
      const result = await api.portalMembership();
      if (!result.url.startsWith("https://")) throw new Error(t("membership.paymentError"));
      window.location.assign(result.url);
    } catch (e) {
      setMessage((e as Error).message || t("membership.paymentError"));
      setBusy(false);
    }
  }

  return (
    <ChildShell cid={cid}>
      <main className="page narrow">
        <div className="row nowrap">
          <div className="icon-box"><CreditCard size={22} aria-hidden="true" /></div>
          <div className="grow">
            <h1>{t("membership.title")}</h1>
            <p className="small muted">{t("membership.premium")}</p>
          </div>
        </div>
        {membership.loading && !membership.data && <Loading />}
        {Boolean(membership.error) && <ErrorBox error={membership.error} onRetry={membership.reload} />}
        {membership.data && (
          <>
            <section className="card stack">
              <div className="row nowrap">
                <ShieldCheck size={24} className="good" aria-hidden="true" />
                <div className="grow">
                  <h2>{membership.data.active ? t("membership.premium") : t("membership.free")}</h2>
                  {membership.data.activeUntil > 0 && (
                    <p className="small muted">{t("membership.activeUntil", { date: fmtDate(membership.data.activeUntil) })}</p>
                  )}
                  {membership.data.stripeStatus && <p className="small muted">{t("membership.paid")}</p>}
                </div>
              </div>
              {membership.data.stripeStatus === "past_due" && <div className="notice warn" role="alert">{t("membership.pastDue")}</div>}
              {membership.data.canManage && (
                <button className="btn block" disabled={busy} onClick={() => (session.parent ? manage() : setPin("manage"))}>
                  {t("membership.manage")}
                </button>
              )}
              {!membership.data.active && membership.data.stripeConfigured && (
                <button className="btn primary block" disabled={busy} onClick={() => (session.parent ? checkout() : setPin("checkout"))}>
                  {t("membership.checkout")}
                </button>
              )}
              {!membership.data.active && membership.data.stripeConfigured && <p className="small muted">{t("membership.codeAtCheckout")}</p>}
              {!membership.data.stripeConfigured && <p className="small muted">{t("membership.paymentMissing")}</p>}
            </section>
            <section className="card stack">
              <div className="row nowrap">
                <Gift size={22} aria-hidden="true" />
                <div className="grow"><h2>{t("membership.promoLabel")}</h2></div>
              </div>
              <div className="row nowrap">
                <input className="input grow" value={code} maxLength={64} autoCapitalize="characters"
                  placeholder={t("membership.promoPlaceholder")} onChange={(e) => setCode(e.target.value)} />
                <button className="btn secondary" disabled={busy || !code.trim()} onClick={redeem}>
                  {t("membership.redeem")}
                </button>
              </div>
              {message && <p className="small" aria-live="polite">{message}</p>}
            </section>
          </>
        )}
      </main>
      {pin && <PinPad onClose={() => setPin("")} onOk={() => { const a = pin; setPin(""); if (a === "manage") manage(); else checkout(); }} />}
    </ChildShell>
  );
}
