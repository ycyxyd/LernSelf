import type { ReactNode } from "react";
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
      template: "This is a template. Before going live, the operator must complete it for the actual setup and have the German version reviewed by a lawyer.",
      missing: "(not configured)",
      sections: [
        { h: "1. Controller" },
        { h: "2. What data we store", list: [
          "Parent account: email address, hashed password and parent PIN, time of consent to this notice.",
          "Child profile: nickname (no real name needed), avatar colour, grade, app language, optionally federal state and school type, and the learning rules set by parents.",
          "Learning records: answers and results, level per topic, placement tests, vocabulary reviews, learning time. Pronunciation is generated on the device and not uploaded.",
          `AI: conversations with the AI tutor, deleted automatically after ${days} days, and the topics entered for AI learning paths together with the generated content.`,
          "Technical data: to prevent brute-force attacks the server keeps the IP address of sign-in requests in memory for a short time. It is not written to the database.",
        ] },
        { h: "3. Purposes and legal bases", p: "The data is used only to provide the learning service, to produce reports for parents and for safety (Art. 6(1)(b) GDPR). For children under 16, parents give consent (Art. 6(1)(a), Art. 8 GDPR). No advertising, no profiling, no sale of data, no third-party analytics." },
        { h: "4. AI tutor and AI learning paths", p: `When parents allow AI, the child's question, the current topic and exercise, and for learning paths the grade, subject, federal state, school type and the topic entered are sent to the AI service configured by the operator (currently: ${ai}). Phone numbers, email addresses and addresses are filtered out beforehand. The nickname, the account and the learning records are not sent. Parents can switch AI off at any time in the parent area; nothing is sent to the AI service after that.` },
        { h: "5. Storage period", p: `Data is kept until parents delete the child's profile or the parent account. AI conversations are deleted automatically after ${days} days.` },
        { h: "6. Your rights", p: "In the parent area you can export all data at any time (Art. 15, 20 GDPR), correct the child's profile (Art. 16), delete a profile or the whole account (Art. 17) and withdraw consent (Art. 7(3)). You also have the right to lodge a complaint with a data protection authority (Art. 77)." },
      ],
    };
  if (lang === "zh")
    return {
      template: "这是模板。正式上线前，运营方需要根据实际部署补全信息，并请律师审核德语版本。",
      missing: "（未配置）",
      sections: [
        { h: "1. 负责方" },
        { h: "2. 我们保存哪些数据", list: [
          "家长账号：邮箱、加密后的密码和家长 PIN、同意隐私说明的时间。",
          "孩子档案：昵称（不需要真实姓名）、头像颜色、年级、App 语言、可选填的联邦州和学校类型、家长设置的学习规则。",
          "学习记录：作答和对错、各知识点的掌握度、摸底测评、背单词的复习记录、学习时长。单词发音在设备本地生成，不上传。",
          `AI：和 AI 助教的对话，保存 ${days} 天后自动删除；生成 AI 学习路径时输入的主题和生成的内容。`,
          "技术数据：为了防止暴力破解，服务器在内存里短时间记录登录请求的 IP 地址，不写入数据库。",
        ] },
        { h: "3. 用途和法律依据", p: "数据只用于提供学习服务、生成家长报告和保障安全（DSGVO 第 6 条第 1 款 b 项）。孩子未满 16 岁，由家长代为同意（第 6 条第 1 款 a 项、第 8 条）。不做广告，不做用户画像，不卖数据，不接第三方统计工具。" },
        { h: "4. AI 助教和 AI 学习路径", p: `家长允许使用 AI 后，孩子的提问、当前知识点和题目，以及生成学习路径时的年级、科目、联邦州、学校类型和输入的主题，会发给运营方配置的 AI 服务（当前：${ai}）。发送前会过滤电话、邮箱、住址等个人信息。不会发送昵称、账号和学习记录。家长可以随时在家长中心关掉 AI，关掉以后不再向 AI 服务发送任何内容。` },
        { h: "5. 保存期限", p: `数据保存到家长删除孩子档案或家长账号为止。AI 对话记录 ${days} 天后自动删除。` },
        { h: "6. 您的权利", p: "您可以随时在家长中心导出全部数据（DSGVO 第 15、20 条），修改孩子档案（第 16 条），删除档案或整个账号（第 17 条），撤回同意（第 7 条第 3 款）。您也有权向数据保护监管机构投诉（第 77 条）。" },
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
      { h: "4. KI-Tutor und KI-Lernpfade", p: `Wenn Eltern die KI erlauben, gehen die Frage des Kindes, das aktuelle Thema und die Aufgabe sowie bei Lernpfaden Klasse, Fach, Bundesland, Schulform und das eingegebene Thema an den vom Betreiber eingerichteten KI-Dienst (derzeit: ${ai}). Telefonnummern, E-Mail-Adressen und Adressen werden vorher herausgefiltert. Spitzname, Konto und Lerndaten werden nicht übermittelt. Eltern können die KI im Elternbereich jederzeit ausschalten. Danach wird nichts mehr an den KI-Dienst gesendet.` },
      { h: "5. Speicherdauer", p: `Die Daten bleiben gespeichert, bis Eltern das Profil des Kindes oder das Elternkonto löschen. KI-Gespräche werden nach ${days} Tagen automatisch gelöscht.` },
      { h: "6. Ihre Rechte", p: "Im Elternbereich können Sie jederzeit alle Daten exportieren (Art. 15, 20 DSGVO), das Profil berichtigen (Art. 16), ein Profil oder das ganze Konto löschen (Art. 17) und Ihre Einwilligung widerrufen (Art. 7 Abs. 3). Sie haben außerdem das Recht, sich bei einer Datenschutz-Aufsichtsbehörde zu beschweren (Art. 77)." },
    ],
  };
}

export function Privacy() {
  const { meta } = useMeta();
  const lang = useLang();
  const op = meta?.operator;
  const ai = [meta?.tutorBackend, meta?.pathsBackend].filter((x, i, a) => x && a.indexOf(x) === i).join(", ") || "offline";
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
