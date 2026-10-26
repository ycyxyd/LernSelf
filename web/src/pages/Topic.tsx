import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { TutorPanel } from "../components/TutorPanel";
import { ErrorBox, Loading, Mascot, Stars, SUBJECT_ICON, TopBar, useLoad } from "../components/ui";
import { api } from "../lib/api";

export function TopicPage() {
  const { cid = "", tid = "" } = useParams();
  const { data: t, error, loading, reload } = useLoad(() => api.topic(cid, tid), [cid, tid]);
  const [tutor, setTutor] = useState<null | "explain" | "chat">(null);

  if (loading && !t) return <Loading />;
  if (error && !t)
    return (
      <main className="page">
        <ErrorBox error={error} onRetry={reload} />
      </main>
    );
  if (!t) return null;

  const weakPre = t.prerequisites.filter((p) => p.strength === "hard" && (p.stars ?? 0) < 1);

  return (
    <>
      <TopBar title={t.name} back={`/learn/${cid}/map/${t.subject}/${t.grade}`} />
      <main className="page narrow">
        <div className="row" style={{ gap: 6 }}>
          <span className="chip">
            {SUBJECT_ICON[t.subject]} {t.gradeLabel}
          </span>
          {t.domain && <span className="chip">{t.domain}</span>}
        </div>
        <h1 style={{ marginTop: 10 }}>{t.name}</h1>
        <div className="muted tiny">{t.unit}</div>

        <div className="card" style={{ marginTop: 14 }}>
          <div className="row between">
            <span className="label">我的掌握</span>
            <Stars n={t.state?.stars ?? 0} />
          </div>
          <div className="muted tiny">
            {t.state?.attempts ? `做过 ${t.state.attempts} 道题，对了 ${t.state.correct ?? 0} 道` : "还没练过"}
            {t.state?.due ? " · 到复习时间了" : ""}
          </div>
        </div>

        {t.summary && (
          <div className="card soft" style={{ marginTop: 14 }}>
            <h3>要点</h3>
            <p style={{ margin: 0 }}>{t.summary}</p>
          </div>
        )}
        {t.goals.length > 0 && (
          <div className="card soft" style={{ marginTop: 14 }}>
            <h3>学会以后我能……</h3>
            <ul style={{ margin: 0, paddingLeft: "1.2em" }}>
              {t.goals.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          </div>
        )}

        {weakPre.length > 0 && (
          <div className="notice" style={{ marginTop: 14 }}>
            <b>小提醒：</b>这个知识点要用到下面的内容，先看看它们会更轻松。
          </div>
        )}

        <div className="stack" style={{ marginTop: 18 }}>
          {t.questionCount > 0 ? (
            <Link className="btn primary lg block" to={`/learn/${cid}/practice/${t.id}`}>
              ✏️ 开始练习（{t.questionCount} 道题里挑）
            </Link>
          ) : (
            <div className="card soft">这个知识点还没有练习题，可以先请小灯讲一讲。</div>
          )}
          <button className="btn lg block" onClick={() => setTutor("explain")}>
            <Mascot size={30} /> 请小灯讲一讲
          </button>
        </div>

        {t.prerequisites.length > 0 && (
          <section className="section">
            <h3>先要会的</h3>
            <div className="trail">
              {t.prerequisites.map((p) => (
                <Link key={p.id} to={`/learn/${cid}/topic/${p.id}`} className="stone"
                  style={{ color: "inherit", textDecoration: "none" }}>
                  <span className="name">{p.name}</span>
                  <span className="row between" style={{ width: "100%" }}>
                    <span className="muted tiny">{p.gradeLabel}{p.strength === "soft" ? " · 有帮助" : ""}</span>
                    <Stars n={p.stars ?? 0} />
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}
        {t.next.length > 0 && (
          <section className="section">
            <h3>学会以后可以学</h3>
            <div className="row">
              {t.next.slice(0, 8).map((n) => (
                <Link key={n.id} to={`/learn/${cid}/topic/${n.id}`} className="chip">
                  {n.name} →
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>
      {!tutor && (
        <button className="btn primary tutor-fab" onClick={() => setTutor("chat")}>
          <Mascot size={36} /> 问小灯
        </button>
      )}
      {tutor && (
        <TutorPanel
          cid={cid}
          topicId={t.id}
          topicName={t.name}
          start={tutor === "explain" ? { mode: "explain" } : null}
          onClose={() => setTutor(null)}
        />
      )}
    </>
  );
}
