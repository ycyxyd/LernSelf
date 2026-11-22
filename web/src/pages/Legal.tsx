import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Footer, Loading, TopBar } from "../components/ui";
import { rich, t, useLang, type Key, type Lang } from "../i18n";
import { session } from "../lib/api";
import { useMeta } from "../lib/meta";
import { isNative } from "../lib/native";

/** Externer Link. In der App nur nach Eingabe der Eltern-PIN anklickbar (Elternschranke der App-Stores). */
function ExtLink({ href, children }: { href: string; children: ReactNode }) {
  if (isNative && !session.parent) {
    return (
      <span title={href}>
        {children} <span className="muted xsmall">({href})</span>
      </span>
    );
  }
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}

const SOFTWARE = [
  { name: "", key: "about.deeptutor" as Key, license: "Apache-2.0", by: "HKUDS, The University of Hong Kong", url: "https://github.com/HKUDS/DeepTutor" },
  { name: "React / React DOM", license: "MIT", by: "Meta Platforms, Inc.", url: "https://github.com/facebook/react" },
  { name: "React Router", license: "MIT", by: "Remix Software Inc.", url: "https://github.com/remix-run/react-router" },
  { name: "DOMPurify", license: "Apache-2.0 / MPL-2.0", by: "Cure53", url: "https://github.com/cure53/DOMPurify" },
  { name: "Capacitor", license: "MIT", by: "Ionic", url: "https://github.com/ionic-team/capacitor" },
  { name: "Capacitor Text-to-Speech", license: "MIT", by: "Capacitor Community", url: "https://github.com/capacitor-community/text-to-speech" },
  { name: "Lucide Icons", license: "ISC", by: "Lucide Contributors", url: "https://github.com/lucide-icons/lucide" },
  { name: "Inter", license: "SIL OFL 1.1", by: "Rasmus Andersson", url: "https://github.com/rsms/inter" },
  { name: "FastAPI", license: "MIT", by: "Sebastián Ramírez", url: "https://github.com/fastapi/fastapi" },
  { name: "Uvicorn", license: "BSD-3-Clause", by: "Encode OSS", url: "https://github.com/encode/uvicorn" },
  { name: "HTTPX", license: "BSD-3-Clause", by: "Encode OSS", url: "https://github.com/encode/httpx" },
  { name: "websockets", license: "BSD-3-Clause", by: "Aymeric Augustin", url: "https://github.com/python-websockets/websockets" },
  { name: "Pydantic", license: "MIT", by: "Pydantic Services Inc.", url: "https://github.com/pydantic/pydantic" },
  { name: "MCP Python SDK", license: "MIT", by: "Anthropic, PBC", url: "https://github.com/modelcontextprotocol/python-sdk" },
];

function review(status: string): string {
  const key = `review.${status}` as Key;
  const text = t(key);
  return text === key ? status : text;
}

function PackCard({ p, note }: { p: { id: string; name: string; version: string; review_status: string; license: { spdx: string; url: string | null; commercial: boolean; attribution: string; source: string | null } }; note?: string }) {
  return (
    <div className="card stack tight">
      <h3>{p.name}</h3>
      <div className="small">
        {rich("about.license", { spdx: p.license.url ? <ExtLink href={p.license.url}>{p.license.spdx}</ExtLink> : p.license.spdx })}
        {" · "}
        {p.license.commercial ? t("about.commercialOk") : t("about.ncOnly")}
        {" · "}
        {review(p.review_status)}
        {" · "}
        {t("about.version", { v: p.version })}
      </div>
      <p className="small">{p.license.attribution}</p>
      {p.license.source && (
        <p className="small">{rich("about.source", { link: <ExtLink href={p.license.source}>{p.license.source}</ExtLink> })}</p>
      )}
      {note && <p className="xsmall muted">{note}</p>}
    </div>
  );
}

export function About() {
  const { meta } = useMeta();
  useLang();
  return (
    <>
      <TopBar title={t("footer.about")} back />
      <main className="page prose">
        <h1>{t("about.title")}</h1>
        <p>{t("about.lead")}</p>
        {!meta && <Loading />}
        {meta && (
          <>
            <p>
              {t("about.mode", {
                mode: meta.commercialMode ? t("about.commercial") : t("about.noncommercial"),
                tutor: meta.tutorBackend,
                paths: meta.pathsBackend ?? t("about.off"),
              })}
            </p>
            <h2>{t("about.content")}</h2>
            {meta.packs.map((p) => (
              <PackCard key={p.id} p={p} note={p.license.commercial ? undefined : t("about.asis")} />
            ))}
            {meta.vocabPacks.length > 0 && <h2>{t("about.words")}</h2>}
            {meta.vocabPacks.map((p) => (
              <PackCard key={p.id} p={p} note={t("about.wordsNote")} />
            ))}
            {meta.blockedPacks.length > 0 && (
              <div className="notice">
                {t("about.blocked", { list: meta.blockedPacks.map((b) => `${b.name} (${b.license})`).join(", ") })}
              </div>
            )}
          </>
        )}
        <h2>{t("about.software")}</h2>
        <table className="table">
          <thead>
            <tr>
              <th>{t("about.component")}</th>
              <th>{t("about.lic")}</th>
            </tr>
          </thead>
          <tbody>
            {SOFTWARE.map((s) => (
              <tr key={s.url}>
                <td>
                  <ExtLink href={s.url}>{s.key ? t(s.key) : s.name}</ExtLink>
                  <div className="xsmall muted">{s.by}</div>
                </td>
                <td>{s.license}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="xsmall muted">{t("about.dtNote")}</p>
        <h2>{t("about.tutorTitle")}</h2>
        <p>{t("about.tutorText")}</p>
        <h2>{t("about.aiSafetyTitle")}</h2>
        <p>{t("about.aiSafetyText")}</p>
      </main>
      <Footer />
    </>
  );
}

type PrivacyText = { template: string; missing: string; sections: { h: string; p?: string; list?: string[] }[] };

/** Datenschutzerklärung. Maßgeblich ist die deutsche Fassung; Englisch und Chinesisch sind Übersetzungen. */
function privacyText(lang: Lang, days: number, ai: string): PrivacyText {
  if (lang === "en")
    return {
      template: "This is a template. Before launch, the operator must adapt it to the actual setup and have it reviewed by a lawyer.",
      missing: "(not set up)",
      sections: [
        { h: "1. Controller" },
        { h: "2. What data we store", list: [
          "Parent account: email address, password and parent PIN (stored as a hash), time of consent.",
          "Child's profile: nickname (no real name needed), avatar colour, grade, app language, optionally federal state and school type, and the learning rules set by the parents.",
          "Learning data: answers and results, level per topic, placement tests, vocabulary reviews, learning time. Pronunciation is generated on the device and is not uploaded.",
          `AI: conversations with the AI tutor, deleted automatically after ${days} days, and the topics entered for AI learning paths together with the generated content.`,
          "Technical data: to protect against attacks, the server briefly keeps the IP address of sign-in attempts in memory. It is not written to the database.",
        ] },
        { h: "3. Purposes and legal bases", p: "The data is used only to provide the learning service, to create reports for parents and to keep the service secure (Art. 6(1)(b) GDPR). For children under 16, the parents give consent (Art. 6(1)(a), Art. 8 GDPR). There is no advertising, no profiling, no sale of data and no third-party analytics." },
        { h: "4. AI tutor and AI learning paths", p: `If parents allow AI, the child's question, the current topic and the exercise are sent to the AI service set up by the operator (currently: ${ai}). For learning paths, the grade, subject, federal state, school type and the topic entered are sent as well. Phone numbers, email addresses and postal addresses are filtered out first. The nickname, the account and the learning data are not sent. Parents can switch AI off at any time in the parent area. After that, nothing more is sent to the AI service. If the AI service processes data outside the EU, the transfer is based on the safeguards named by the operator (for example EU standard contractual clauses).` },
        { h: "5. Reports", p: "If something is reported in the app (an AI answer or a mistake in an exercise), we store the reported text, the reason and the time so the operator can check it. Reports are deleted together with the account, and after 12 months at the latest." },
        { h: "6. Storage period", p: `The data is kept until parents delete the child's profile or the parent account. AI conversations are deleted automatically after ${days} days.` },
        { h: "7. Your rights", p: "In the parent area you can export all data at any time (Art. 15, 20 GDPR), correct the profile (Art. 16), delete a profile or the whole account (Art. 17) and withdraw your consent (Art. 7(3)). You also have the right to complain to a data protection supervisory authority (Art. 77)." },
      ],
    };
  if (lang === "zh")
    return {
      template: "这是一份模板。正式上线前，运营方必须按实际运行情况修改，并请律师审核。",
      missing: "（未设置）",
      sections: [
        { h: "1. 数据控制者" },
        { h: "2. 我们保存哪些数据", list: [
          "家长账号：邮箱地址、以哈希值保存的密码和家长 PIN、表示同意的时间。",
          "孩子档案：昵称（不需要真实姓名）、头像颜色、年级、App 语言、自愿填写的联邦州和学校类型、家长设定的学习规则。",
          "学习数据：作答和结果、每个知识点的掌握度、摸底测评、单词复习记录、学习时长。发音在设备上生成，不会上传。",
          `AI：与 AI 助教的对话（${days} 天后自动删除），以及为 AI 学习路径输入的主题和生成的内容。`,
          "技术数据：为了防范攻击，服务器会在内存中短时间记录登录尝试的 IP 地址，不会写入数据库。",
        ] },
        { h: "3. 目的和法律依据", p: "这些数据只用于提供学习服务、为家长生成报告和保障安全（DSGVO 第 6 条第 1 款 b 项）。孩子未满 16 岁时，由家长表示同意（DSGVO 第 6 条第 1 款 a 项、第 8 条）。没有广告，不做用户画像，不出售数据，也不使用第三方分析服务。" },
        { h: "4. AI 助教和 AI 学习路径", p: `家长允许使用 AI 后，孩子的提问、当前知识点和题目会发送给运营方设置的 AI 服务（目前：${ai}）。生成学习路径时，还会发送年级、科目、联邦州、学校类型和输入的主题。电话号码、邮箱地址和住址会事先过滤掉。昵称、账号和学习数据不会发送。家长可以随时在家长中心关闭 AI，关闭后不再向 AI 服务发送任何内容。如果 AI 服务在欧盟以外处理数据，传输依据运营方说明的保障措施（例如欧盟标准合同条款）。` },
        { h: "5. 反馈记录", p: "如果在 App 里反馈了内容（AI 的回答或题目里的错误），我们会保存被反馈的文字、原因和时间，供运营方检查。反馈记录随账号一起删除，最迟 12 个月后删除。" },
        { h: "6. 保存期限", p: `数据会一直保存，直到家长删除孩子档案或家长账号。AI 对话在 ${days} 天后自动删除。` },
        { h: "7. 您的权利", p: "在家长中心，您可以随时导出全部数据（DSGVO 第 15、20 条），更正档案（第 16 条），删除某个档案或整个账号（第 17 条），以及撤回同意（第 7 条第 3 款）。您还有权向数据保护监管机构投诉（第 77 条）。" },
      ],
    };
  return {
    template: "Dies ist eine Vorlage. Vor dem Start muss der Betreiber sie an den tatsächlichen Betrieb anpassen und anwaltlich prüfen lassen.",
    missing: "(nicht eingerichtet)",
    sections: [
      { h: "1. Verantwortlicher" },
      { h: "2. Welche Daten wir speichern", list: [
        "Elternkonto: E-Mail-Adresse, Passwort und Eltern-PIN als Hash, Zeitpunkt der Einwilligung.",
        "Profil des Kindes: Spitzname (kein echter Name nötig), Avatarfarbe, Klasse, Sprache der App, freiwillig Bundesland und Schulform, die Lernregeln der Eltern.",
        "Lerndaten: Antworten und Ergebnisse, Lernstand je Thema, Einstufungstests, Vokabel-Wiederholungen, Lernzeit. Die Aussprache entsteht auf dem Gerät und wird nicht hochgeladen.",
        `KI: Gespräche mit dem KI-Tutor, automatisch gelöscht nach ${days} Tagen, sowie die für KI-Lernpfade eingegebenen Themen und die erzeugten Inhalte.`,
        "Technische Daten: Zum Schutz vor Angriffen merkt sich der Server die IP-Adresse von Anmeldeversuchen kurzzeitig im Arbeitsspeicher. Sie wird nicht in die Datenbank geschrieben.",
      ] },
      { h: "3. Zwecke und Rechtsgrundlagen", p: "Die Daten dienen nur dazu, das Lernangebot bereitzustellen, Berichte für Eltern zu erstellen und die Sicherheit zu gewährleisten (Art. 6 Abs. 1 lit. b DSGVO). Für Kinder unter 16 Jahren willigen die Eltern ein (Art. 6 Abs. 1 lit. a, Art. 8 DSGVO). Es gibt keine Werbung, kein Profiling, keinen Verkauf von Daten und keine Analysedienste Dritter." },
      { h: "4. KI-Tutor und KI-Lernpfade", p: `Wenn Eltern die KI erlauben, gehen die Frage des Kindes, das aktuelle Thema und die Aufgabe sowie bei Lernpfaden Klasse, Fach, Bundesland, Schulform und das eingegebene Thema an den vom Betreiber eingerichteten KI-Dienst (derzeit: ${ai}). Telefonnummern, E-Mail-Adressen und Adressen werden vorher herausgefiltert. Spitzname, Konto und Lerndaten werden nicht übermittelt. Eltern können die KI im Elternbereich jederzeit ausschalten. Danach wird nichts mehr an den KI-Dienst gesendet. Verarbeitet der KI-Dienst Daten außerhalb der EU, erfolgt die Übermittlung auf Grundlage der vom Betreiber genannten Garantien (zum Beispiel EU-Standardvertragsklauseln).` },
      { h: "5. Meldungen", p: "Wird in der App etwas gemeldet (eine KI-Antwort oder ein Fehler in einer Aufgabe), speichern wir den gemeldeten Text, den Grund und den Zeitpunkt, damit der Betreiber ihn prüfen kann. Meldungen werden mit dem Konto gelöscht, spätestens nach 12 Monaten." },
      { h: "6. Speicherdauer", p: `Die Daten bleiben gespeichert, bis Eltern das Profil des Kindes oder das Elternkonto löschen. KI-Gespräche werden nach ${days} Tagen automatisch gelöscht.` },
      { h: "7. Ihre Rechte", p: "Im Elternbereich können Sie jederzeit alle Daten exportieren (Art. 15, 20 DSGVO), das Profil berichtigen (Art. 16), ein Profil oder das ganze Konto löschen (Art. 17) und Ihre Einwilligung widerrufen (Art. 7 Abs. 3). Sie haben außerdem das Recht, sich bei einer Datenschutz-Aufsichtsbehörde zu beschweren (Art. 77)." },
    ],
  };
}

export function Privacy() {
  const { meta } = useMeta();
  const lang = useLang();
  const op = meta?.operator;
  const ai = meta?.aiProvider || "-";
  const text = privacyText(lang, meta?.tutorLogDays ?? 90, ai);
  return (
    <>
      <TopBar title={t("privacy.title")} back />
      <main className="page prose">
        <h1>{t("privacy.title")}</h1>
        <p className="notice">
          {text.template} {t("privacy.translation")}
        </p>
        {text.sections.map((s, i) => (
          <section key={s.h}>
            <h2>{s.h}</h2>
            {i === 0 && (
              <p>
                {op?.name || text.missing}
                <br />
                {op?.address || text.missing}
                <br />
                {op?.email || text.missing}
              </p>
            )}
            {s.p && <p>{s.p}</p>}
            {s.list && (
              <ul>
                {s.list.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
        <p>
          <Link to="/delete-account">{t("delete.title")}</Link>
        </p>
      </main>
      <Footer />
    </>
  );
}

export function Imprint() {
  const { meta } = useMeta();
  useLang();
  const op = meta?.operator;
  const missing = !op?.name || !op?.address || !op?.email;
  return (
    <>
      <TopBar title={t("footer.imprint")} back />
      <main className="page prose">
        <h1>Impressum</h1>
        {missing && <p className="notice">{t("imprint.missing")}</p>}
        <p>
          <b>Angaben gemäß § 5 DDG</b>
          <br />
          {op?.name || "-"}
          <br />
          {op?.address || "-"}
        </p>
        <p>
          <b>Kontakt</b>
          <br />
          E-Mail: {op?.email || "-"}
        </p>
      </main>
      <Footer />
    </>
  );
}

/** Öffentliche Seite zur Kontolöschung (Google Play verlangt dafür eine Web-Adresse). */
export function DeleteAccount() {
  const { meta } = useMeta();
  useLang();
  const email = meta?.operator?.email || "-";
  return (
    <>
      <TopBar title={t("delete.title")} back />
      <main className="page prose">
        <h1>{t("delete.title")}</h1>
        <p>{t("delete.intro")}</p>
        <ol>
          <li>{t("delete.step1")}</li>
          <li>{t("delete.step2")}</li>
          <li>{t("delete.step3", { section: t("acc.title"), button: t("acc.del") })}</li>
        </ol>
        <p>{t("delete.what")}</p>
        <p>{t("delete.noAccess", { email })}</p>
        <p>
          <Link className="btn" to="/login">{t("delete.login")}</Link>
        </p>
      </main>
      <Footer />
    </>
  );
}
